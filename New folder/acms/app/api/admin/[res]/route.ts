```ts
import { FINANCE_QUEUE_STATUSES } from '@/lib/payment-core';
import { decideFinance, receiptMismatches } from '@/lib/finance-core';
import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import {
  tempPasswordFields,
  stripSecrets,
} from '@/lib/biometric-access-core';
import {
  activeLink,
  sendDirect,
} from '@/lib/notifications/service';
import { z } from 'zod';
import { db } from '@/lib/db';
import { audit, writeAuditTx } from '@/lib/auth';
import {
  actor,
  forbidden,
  badInput,
  type Actor,
} from '@/lib/guard';
import { requestScope } from '@/lib/access';
import { textToSchema } from '@/lib/forms';
import {
  validateStaffNew,
  validateStaffEdit,
} from '@/lib/validation/profile';
import {
  parseDataUrl,
  prepareFace,
  discard,
  faceData,
} from '@/lib/face/store';
import {
  assignableRoles,
  canManageTarget,
  validateAssignment,
  isSectionRole,
  SECTION_ROLE_DEPT,
  CASE_AUDIT_PREFIXES,
} from '@/lib/rbac-core';

export const dynamic = 'force-dynamic';

type C = {
  params: Promise<{ res: string }>;
};

const can = (a: Actor, permission: string) =>
  (a.permissions as string[]).includes(permission);

const scopeOf = (a: Actor) =>
  requestScope({
    id: a.id,
    username: a.username,
    fullName: '',
    role: a.role,
  });

const gone = () =>
  NextResponse.json(
    {
      error:
        'این عملیات منتقل شده است؛ از «مدیریت شعب و نمایندگی‌ها» استفاده کنید.',
    },
    { status: 410 },
  );

const csvCell = (value: unknown) => {
  let text = String(value ?? '');

  if (/^[=+\-@\t\r]/.test(text)) {
    text = "'" + text;
  }

  return '"' + text.replace(/"/g, '""') + '"';
};

const PASSWORD = z
  .string()
  .min(10)
  .max(128)
  .regex(/[A-Za-z]/)
  .regex(/[0-9]/);

export async function GET(req: NextRequest, { params }: C) {
  const { res } = await params;
  const a = await actor();

  if (!a || a.role === 'CITIZEN') {
    return forbidden();
  }

  if (res === 'stats') {
    if (!can(a, 'report.view')) return forbidden();

    const scope = await scopeOf(a);
    if (!scope) return forbidden();

    const financeAllowed = can(a, 'finance.view');

    const [
      total,
      users,
      revenue,
      byStatus,
      byOffice,
      pending,
    ] = await Promise.all([
      db.consularRequest.count({
        where: scope.where,
      }),

      a.role === 'SUPER_ADMIN'
        ? db.user.count({
            where: { role: 'CITIZEN' },
          })
        : Promise.resolve(null),

      financeAllowed
        ? db.payment.aggregate({
            where: {
              status: 'APPROVED',
              request: scope.where,
            },
            _sum: { amount: true },
          })
        : Promise.resolve(null),

      db.consularRequest.groupBy({
        by: ['status'],
        where: scope.where,
        _count: true,
      }),

      db.consularRequest.groupBy({
        by: ['assignedOffice'],
        where: scope.where,
        _count: true,
      }),

      financeAllowed
        ? db.payment.count({
            where: {
              status: 'PENDING',
              request: scope.where,
            },
          })
        : Promise.resolve(null),
    ]);

    return NextResponse.json({
      total,
      users,
      revenue: revenue?._sum.amount || 0,
      byStatus,
      byOffice,
      pending,
    });
  }

  if (res === 'users') {
    if (!can(a, 'staff.manage') && !can(a, 'it.users')) {
      return forbidden();
    }

    const select = {
      id: true,
      username: true,
      fullName: true,
      role: true,
      active: true,
      permissions: true,
      lastLoginAt: true,
      createdAt: true,
      consulateId: true,
      departmentId: true,
      lockedUntil: true,
      failedLogins: true,
      phone: true,
      employeeNo: true,
      jobTitle: true,
      faceProfile: {
        select: { id: true },
      },
    };

    let where: any = {};

    if (a.role !== 'SUPER_ADMIN' && a.role !== 'IT_ADMIN') {
      if (!a.consulateId) return forbidden();

      where = {
        OR: [
          { consulateId: a.consulateId },
          {
            role: 'CITIZEN',
            requests: {
              some: {
                consulateId: a.consulateId,
              },
            },
          },
        ],
      };
    }

    const users = await db.user.findMany({
      where,
      select,
      orderBy: { createdAt: 'desc' },
      take: 300,
    });

    return NextResponse.json(
      stripSecrets(
        users.map(({ faceProfile, ...user }) => ({
          ...user,
          hasFace: !!faceProfile,
        })),
      ),
    );
  }

  if (res === 'payments') {
    if (!can(a, 'finance.view')) return forbidden();

    const scope = await scopeOf(a);
    if (!scope) return forbidden();

    const payments = await db.payment.findMany({
      where: {
        request: scope.where,
      },
      select: {
        id: true,
        requestId: true,
        amount: true,
        reference: true,
        status: true,
        method: true,
        approvedBy: true,
        invoiceId: true,
        currency: true,
        gateway: true,
        gatewayRef: true,
        gatewayTxId: true,
        failureCode: true,
        verifiedAt: true,
        rejectReason: true,
        receiptDocumentId: true,
        bankPaidAt: true,
        bankTraceNumber: true,
        receiptOcrStatus: true,
        receiptDateMatch: true,
        receiptAmountMatch: true,
        receiptTraceMatch: true,
        createdAt: true,
        request: {
          select: {
            trackingCode: true,
            applicantName: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 300,
    });

    return NextResponse.json(payments);
  }

  if (res === 'complaints') {
    if (!can(a, 'complaints.manage')) return forbidden();

    return NextResponse.json(
      await db.complaint.findMany({
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
    );
  }

  if (res === 'audit') {
    let where: any;

    if (a.role === 'SUPER_ADMIN') {
      where = {};
    } else if (can(a, 'audit.view') && a.consulateId) {
      where = {
        user: {
          is: {
            consulateId: a.consulateId,
          },
        },
      };
    } else if (can(a, 'it.logs')) {
      where = {
        NOT: {
          OR: CASE_AUDIT_PREFIXES.map((prefix) => ({
            action: {
              startsWith: prefix,
            },
          })),
        },
      };
    } else {
      return forbidden();
    }

    return NextResponse.json(
      await db.auditLog.findMany({
        where,
        include: {
          user: {
            select: { username: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
    );
  }

  if (res === 'departments') {
    return NextResponse.json(
      await db.department.findMany({
        orderBy: { title: 'asc' },
      }),
    );
  }

  if (res === 'consulates') {
    const all =
      a.role === 'SUPER_ADMIN' || a.role === 'IT_ADMIN';

    if (!all && !a.consulateId) {
      return NextResponse.json([]);
    }

    return NextResponse.json(
      await db.consulate.findMany({
        where: all ? {} : { id: a.consulateId! },
        orderBy: { name: 'asc' },
      }),
    );
  }

  if (res === 'announcements') {
    return NextResponse.json(
      await db.announcement.findMany({
        orderBy: { createdAt: 'desc' },
      }),
    );
  }

  if (res === 'export') {
    if (!can(a, 'export.data')) return forbidden();

    const scope = await scopeOf(a);
    if (!scope) return forbidden();

    const rows = await db.consularRequest.findMany({
      where: scope.where,
      include: { service: true },
      orderBy: { createdAt: 'desc' },
      take: 5000,
    });

    const csv =
      '\ufeffcode,service,applicant,status,payment,office,date\n' +
      rows
        .map((row) =>
          [
            row.trackingCode,
            row.service.title,
            row.applicantName,
            row.status,
            row.paymentStatus,
            row.assignedOffice,
            row.createdAt.toISOString(),
          ]
            .map(csvCell)
            .join(','),
        )
        .join('\n');

    await audit(a.id, 'EXPORT_CSV', undefined, 'rows=' + rows.length);

    return new NextResponse(csv, {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition':
          'attachment; filename=acms-requests.csv',
        'cache-control': 'private, no-store',
      },
    });
  }

  return forbidden();
}

export async function POST(req: NextRequest, { params }: C) {
  const { res } = await params;
  const a = await actor();

  if (!a || a.role === 'CITIZEN') {
    return forbidden();
  }

  try {
    const body = await req.json();

    if (res === 'announcements') {
      if (a.role !== 'SUPER_ADMIN') return forbidden();

      const data = z
        .object({
          title: z.string().min(3).max(200),
          body: z.string().min(3).max(4000),
        })
        .parse(body);

      await db.announcement.create({ data });

      await audit(
        a.id,
        'ANNOUNCEMENT_CREATED',
        data.title,
      );
    } else if (res === 'consulates') {
      return gone();
    } else if (res === 'users') {
      if (!can(a, 'staff.manage')) return forbidden();

      const isSuper = a.role === 'SUPER_ADMIN';

      if (
        !isSuper &&
        body &&
        typeof body.password === 'string' &&
        body.password
      ) {
        return badInput(
          'مدیر شعبه رمز کارمند را تعیین نمی‌کند؛ رمز اولیه توسط سرور ساخته می‌شود.',
        );
      }

      const validation = validateStaffNew(body, {
        passwordRequired: isSuper,
      });

      if (!validation.ok) {
        return NextResponse.json(
          {
            error: validation.error,
            fields: validation.errors,
          },
          { status: 400 },
        );
      }

      const extra = z
        .object({
          role: z.string(),
          consulateId: z.string().nullish(),
          departmentId: z.string().nullish(),
          permissions: z.string().max(300).default(''),
        })
        .parse(body);

      const data = {
        ...validation.data,
        ...extra,
      };

      if (!assignableRoles(a.role).includes(data.role)) {
        return forbidden();
      }

      let consulateId = data.consulateId || null;

      if (a.role === 'CONSULAR_ADMIN') {
        if (
          !a.consulateId ||
          (consulateId && consulateId !== a.consulateId)
        ) {
          return forbidden();
        }

        consulateId = a.consulateId;
      }

      let department: {
        id: string;
        code: string;
      } | null = null;

      if (isSectionRole(data.role)) {
        department = await db.department.findUnique({
          where: {
            code: SECTION_ROLE_DEPT[data.role],
          },
          select: {
            id: true,
            code: true,
          },
        });
      } else if (data.departmentId) {
        department = await db.department.findUnique({
          where: { id: data.departmentId },
          select: {
            id: true,
            code: true,
          },
        });
      }

      const assignmentError = validateAssignment({
        role: data.role,
        consulateId,
        departmentCode: department?.code,
      });

      if (assignmentError) {
        return badInput(assignmentError);
      }

      if (
        consulateId &&
        !(await db.consulate.findFirst({
          where: {
            id: consulateId,
            active: true,
          },
        }))
      ) {
        return badInput(
          'شعبهٔ انتخاب‌شده معتبر یا فعال نیست.',
        );
      }

      const permissions =
        a.role === 'SUPER_ADMIN' ? data.permissions : '';

      const photo = parseDataUrl(body.photo);

      if (!photo) {
        return NextResponse.json(
          {
            error:
              'عکس ۳×۴ کارمند الزامی است (JPEG یا PNG، حداکثر ۱٫۵ مگابایت).',
            fields: {
              photo: 'عکس ۳×۴ الزامی است.',
            },
          },
          { status: 400 },
        );
      }

      const face = await prepareFace(
        photo,
        body.photoDescriptor,
      );

      if (!face.ok) {
        return NextResponse.json(
          {
            error: face.error,
            fields: { photo: face.error },
          },
          { status: 400 },
        );
      }

      try {
        await db.user.create({
          data: {
            username: data.username,
            fullName: data.fullName,
            phone: data.phone,
            employeeNo: data.employeeNo,
            jobTitle: data.jobTitle,
            role: data.role,
            consulateId,
            departmentId: department?.id ?? null,
            permissions,
            passwordHash: await bcrypt.hash(
              isSuper
                ? data.password
                : randomBytes(24).toString('base64url') +
                    '#Aa1',
              12,
            ),
            ...tempPasswordFields(new Date()),
            faceProfile: {
              create: faceData(face.prep, a.id),
            },
          },
        });
      } catch (error) {
        await discard(face.prep);
        throw error;
      }

      await audit(
        a.id,
        'STAFF_CREATED',
        data.username,
        JSON.stringify({
          role: data.role,
          consulateId,
          credentials: isSuper
            ? 'set-by-super'
            : 'pending-super',
        }),
      );
    } else {
      return badInput();
    }

    return NextResponse.json(
      { ok: true },
      { status: 201 },
    );
  } catch (error: any) {
    return badInput(
      error?.code === 'P2002'
        ? 'این نام کاربری قبلاً ثبت شده است.'
        : undefined,
    );
  }
}

export async function PATCH(req: NextRequest, { params }: C) {
  const { res } = await params;
  const a = await actor();

  if (!a || a.role === 'CITIZEN') {
    return forbidden();
  }

  try {
    const body = await req.json();

    if (res === 'payments') {
      if (!can(a, 'finance.approve')) return forbidden();

      const scope = await scopeOf(a);
      if (!scope) return forbidden();

      const data = z
        .object({
          id: z.string(),
          action: z
            .enum(['approve', 'reject'])
            .default('approve'),
          reason: z.string().max(300).optional(),
          overrideReason: z.string().max(500).optional(),
        })
        .parse(body);

      if (
        data.action === 'reject' &&
        !data.reason?.trim()
      ) {
        return badInput('برای رد پرداخت، دلیل الزامی است.');
      }

      const payment = await db.payment.findFirst({
        where: {
          id: data.id,
          request: scope.where,
        },
        include: {
          request: {
            select: {
              status: true,
              consulateId: true,
              trackingCode: true,
              userId: true,
              service: {
                select: {
                  title: true,
                  departmentId: true,
                },
              },
            },
          },
        },
      });

      if (!payment) {
        return NextResponse.json(
          {
            error:
              'پرداخت یافت نشد یا خارج از دسترسی شماست.',
          },
          { status: 404 },
        );
      }

      const invoice = payment.invoiceId
        ? await db.invoice.findUnique({
            where: { id: payment.invoiceId },
            select: {
              status: true,
              convertedAmount: true,
            },
          })
        : null;

      const decision = decideFinance(
        payment,
        invoice,
        data.action === 'reject' ? 'REJECT' : 'APPROVE',
        data.reason,
        data.overrideReason,
      );

      if (!decision.ok) {
        await audit(
          a.id,
          'PAYMENT_FINANCE_BLOCKED',
          payment.reference,
          decision.code,
        ).catch(() => {});

        return NextResponse.json(
          {
            error: decision.message,
            code: decision.code,
          },
          { status: 409 },
        );
      }

      let done = false;

      try {
        done = await db.$transaction(async (tx) => {
          const updated = await tx.payment.updateMany({
            where: {
              id: payment.id,
              status: {
                in: [...FINANCE_QUEUE_STATUSES],
              },
            },
            data:
              decision.to === 'APPROVED'
                ? {
                    status: 'APPROVED',
                    approvedBy: a.username,
                  }
                : {
                    status: 'REJECTED',
                    approvedBy: a.username,
                    rejectReason: data.reason!.trim(),
                  },
          });

          if (updated.count !== 1) {
            return false;
          }

          if (decision.to === 'APPROVED') {
            if (payment.invoiceId) {
              const invoiceUpdate =
                await tx.invoice.updateMany({
                  where: {
                    id: payment.invoiceId,
                    status: {
                      in: [
                        'ISSUED',
                        'PENDING_APPROVAL',
                      ],
                    },
                  },
                  data: { status: 'PAID' },
                });

              if (invoiceUpdate.count !== 1) {
                throw new Error(
                  'FINANCE_INVOICE_STATE',
                );
              }
            }

            const requestUpdate =
              await tx.consularRequest.updateMany({
                where: {
                  id: payment.requestId,
                  paymentStatus: { not: 'PAID' },
                },
                data: {
                  paymentStatus: 'PAID',
                  paymentReference: payment.reference,
                },
              });

            if (requestUpdate.count !== 1) {
              throw new Error(
                'FINANCE_REQUEST_ALREADY_PAID',
              );
            }

            const department =
              payment.request.service?.departmentId
                ? await tx.department.findUnique({
                    where: {
                      id: payment.request.service.departmentId,
                    },
                    select: { title: true },
                  })
                : null;

            const departmentTitle =
              department?.title ||
              payment.request.service?.title ||
              'بخش خدمات کنسولی';

            const message =
              `پرداخت پرونده ${payment.request.trackingCode} ` +
              `توسط واحد مالی تأیید شد؛ پرونده برای بررسی به ` +
              `${departmentTitle} ارجاع شد.`;

            await tx.requestEvent.create({
              data: {
                requestId: payment.requestId,
                status: payment.request.status,
                fromStatus: payment.request.status,
                consulateId: payment.request.consulateId,
                message,
                actor: 'FINANCE',
              },
            });

            if (payment.request.userId) {
              await tx.message.create({
                data: {
                  userId: payment.request.userId,
                  requestId: payment.requestId,
                  body: message,
                },
              });
            }
          } else {
            await tx.consularRequest.updateMany({
              where: {
                id: payment.requestId,
                paymentStatus: 'PENDING_APPROVAL',
              },
              data: {
                paymentStatus: 'UNPAID',
              },
            });

            if (payment.invoiceId) {
              await tx.invoice.updateMany({
                where: {
                  id: payment.invoiceId,
                  status: 'PENDING_APPROVAL',
                },
                data: {
                  status: 'ISSUED',
                },
              });
            }
          }

          await writeAuditTx(
            tx,
            a.id,
            decision.to === 'APPROVED'
              ? 'PAYMENT_APPROVED'
              : 'PAYMENT_REJECTED',
            payment.reference,
            decision.to === 'REJECTED'
              ? data.reason
              : decision.overridden
                ? 'RECEIPT_MISMATCH_OVERRIDE:' +
                  receiptMismatches(payment).join(',') +
                  ':' +
                  data.overrideReason!.trim()
                : undefined,
          );

          return true;
        });
      } catch (error: any) {
        if (
          typeof error?.message === 'string' &&
          error.message.startsWith('FINANCE_')
        ) {
          await audit(
            a.id,
            'PAYMENT_FINANCE_BLOCKED',
            payment.reference,
            error.message,
          ).catch(() => {});

          return NextResponse.json(
            {
              error:
                'وضعیت فاکتور یا پرونده تغییر کرده است؛ تأیید انجام نشد.',
              code: error.message,
            },
            { status: 409 },
          );
        }

        throw error;
      }

      if (!done) {
        return NextResponse.json(
          {
            error:
              'این پرداخت هم‌زمان توسط شخص دیگری بررسی شد.',
          },
          { status: 409 },
        );
      }
    } else if (res === 'complaints') {
      if (!can(a, 'complaints.manage')) {
        return forbidden();
      }

      const data = z
        .object({
          id: z.string(),
          status: z.enum([
            'RECEIVED',
            'IN_REVIEW',
            'CLOSED',
          ]),
        })
        .parse(body);

      await db.complaint.update({
        where: { id: data.id },
        data: { status: data.status },
      });

      await audit(
        a.id,
        'COMPLAINT_' + data.status,
        data.id,
      );
    } else if (res === 'users') {
      const { id } = z
        .object({ id: z.string() })
        .parse(body);

      const target = await db.user.findUnique({
        where: { id },
        select: {
          id: true,
          role: true,
          consulateId: true,
        },
      });

      if (!target) return badInput();

      if (body.unlock === true) {
        if (
          !can(a, 'it.users') &&
          !can(a, 'staff.manage')
        ) {
          return forbidden();
        }

        if (!canManageTarget(a, target, 'unlock')) {
          return forbidden();
        }

        await db.user.update({
          where: { id },
          data: {
            failedLogins: 0,
            lockedUntil: null,
          },
        });

        await audit(a.id, 'USER_UNLOCKED', id);

        return NextResponse.json({ ok: true });
      }

      if (
        !can(a, 'staff.manage') ||
        !canManageTarget(a, target, 'staff')
      ) {
        return forbidden();
      }

      if (body.edit === true) {
        const validation = validateStaffEdit(body);

        if (!validation.ok) {
          return NextResponse.json(
            {
              error: validation.error,
              fields: validation.errors,
            },
            { status: 400 },
          );
        }

        await db.user.update({
          where: { id },
          data: validation.data,
        });

        await audit(a.id, 'STAFF_EDITED', id);

        return NextResponse.json({ ok: true });
      }

      if (body.resetPassword === true) {
        const temporaryPassword =
          randomBytes(9).toString('base64url') + '#Aa1';

        const viaMessenger =
          a.role !== 'SUPER_ADMIN';

        if (
          viaMessenger &&
          !(await activeLink(id))
        ) {
          return badInput(
            'کارمند به روبیکا متصل نیست؛ بازنشانی رمز فقط توسط مدیر کل ممکن است.',
          );
        }

        await db.user.update({
          where: { id },
          data: {
            passwordHash: await bcrypt.hash(
              temporaryPassword,
              12,
            ),
            failedLogins: 0,
            lockedUntil: null,
            sessionVersion: { increment: 1 },
            ...tempPasswordFields(new Date()),
          },
        });

        if (viaMessenger) {
          const sent = await sendDirect(
            id,
            'رمز موقت ACMS: ' +
              temporaryPassword +
              '\nتا ۲۴ ساعت معتبر است و در اولین ورود باید تغییر کند.',
            'TEMP_PASSWORD',
          );

          if (!sent.ok) {
            await audit(
              a.id,
              'PASSWORD_RESET_SEND_FAILED',
              id,
            );

            return NextResponse.json(
              {
                error:
                  'ارسال رمز موقت ناموفق بود؛ دوباره تلاش کنید.',
              },
              { status: 502 },
            );
          }
        }

        await audit(
          a.id,
          'PASSWORD_RESET',
          id,
          viaMessenger ? 'via=messenger' : 'via=super',
        );

        return NextResponse.json(
          viaMessenger
            ? {
                ok: true,
                delivered: 'messenger',
              }
            : {
                ok: true,
                temp: temporaryPassword,
              },
        );
      }

      const data = z
        .object({ active: z.boolean() })
        .parse(body);

      await db.user.update({
        where: { id },
        data: { active: data.active },
      });

      await audit(
        a.id,
        'USER_ACTIVE_' + data.active,
        id,
      );
    } else if (res === 'services') {
      if (a.role !== 'SUPER_ADMIN') {
        return forbidden();
      }

      const data = z
        .object({
          id: z.string(),
          title: z.string().min(2).optional(),
          fee: z.number().int().min(0).optional(),
          estimatedDays: z.number().int().min(1).optional(),
          requirements: z.string().optional(),
          active: z.boolean().optional(),
          fieldsText: z.string().max(4000).optional(),
        })
        .parse(body);

      if (data.fee !== undefined) {
        return badInput(
          'تعرفه فقط از بخش «مدیریت تعرفه» (با ثبت دلیل و تاریخچه) تغییر می‌کند.',
        );
      }

      const { id, fieldsText, ...updateData } = data;

      await db.service.update({
        where: { id },
        data: {
          ...updateData,
          ...(fieldsText !== undefined
            ? {
                formSchema: textToSchema(fieldsText),
              }
            : {}),
        },
      });

      await audit(a.id, 'SERVICE_UPDATED', id);
    } else {
      return forbidden();
    }

    return NextResponse.json({ ok: true });
  } catch {
    return badInput();
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: C,
) {
  const { res } = await params;
  const a = await actor();

  if (!a || a.role !== 'SUPER_ADMIN') {
    return forbidden();
  }

  const id = req.nextUrl.searchParams.get('id');

  if (!id) return badInput();

  try {
    if (res === 'announcements') {
      await db.announcement.delete({
        where: { id },
      });
    } else if (res === 'services') {
      await db.service.update({
        where: { id },
        data: { active: false },
      });
    } else if (res === 'consulates') {
      return gone();
    } else {
      return badInput();
    }

    await audit(a.id, 'DELETE_' + res, id);

    return NextResponse.json({ ok: true });
  } catch {
    return badInput();
  }
}
```