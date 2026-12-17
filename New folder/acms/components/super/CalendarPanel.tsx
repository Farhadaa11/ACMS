"use client";
import {useCallback, useEffect, useState} from "react";
import {api, dt, useMsg, Loading, Empty, Table} from "./ui";

type Props = {role: string; permissions: string[]; consulateId: string | null};
const STATUS_FA: Record<string, string> = {BOOKED: "رزروشده", ATTENDED: "حاضر", NO_SHOW: "عدم مراجعه", CANCELLED: "لغو‌شده"};
const todayTehran = () => new Intl.DateTimeFormat("en-CA", {timeZone: "Asia/Tehran"}).format(new Date());
const ERR_NET = "خطا در ارتباط با سرور.";

/** تقویم تعطیلات و ثبت حضور/عدم مراجعه. همهٔ کنترل‌های دسترسی در سرور اعمال می‌شود؛ این رابط فقط دکمه‌ها را مطابق مجوز نشان می‌دهد. */
export default function CalendarPanel({role, permissions, consulateId}: Props) {
  const isSuper = role === "SUPER_ADMIN";
  const canApprove = permissions.includes("case.approve");
  const canReview = permissions.includes("case.review");
  const m = useMsg();
  const [branches, setBranches] = useState<{id: string; name: string}[]>([]);
  const [scope, setScope] = useState<string>(consulateId ?? "");
  const [holidays, setHolidays] = useState<any[] | null>(null);
  const [hDate, setHDate] = useState(todayTehran());
  const [hTitle, setHTitle] = useState("");
  const [hAll, setHAll] = useState(false);
  const [day, setDay] = useState(todayTehran());
  const [appts, setAppts] = useState<any[] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isSuper) return;
    api("/api/admin/branches").then((r) => {
      const list = Array.isArray(r.d) ? r.d : [];
      setBranches(list.map((b: any) => ({id: b.id, name: b.name})));
      setScope((s) => s || list[0]?.id || "");
    });
  }, [isSuper]);

  const loadHolidays = useCallback(async () => {
    if (!canApprove) return;
    const r = await api("/api/admin/holidays");
    r.ok ? setHolidays(r.d.holidays) : (setHolidays([]), m.err(r.d?.error || ERR_NET));
  }, [canApprove]);
  const loadAppts = useCallback(async () => {
    if (!canReview || !scope) return;
    setAppts(null);
    const r = await api(`/api/admin/appointments?date=${encodeURIComponent(day)}&consulateId=${encodeURIComponent(scope)}`);
    r.ok ? setAppts(r.d.appointments) : (setAppts([]), m.err(r.d?.error || ERR_NET));
  }, [canReview, day, scope]);
  useEffect(() => { loadHolidays(); }, [loadHolidays]);
  useEffect(() => { loadAppts(); }, [loadAppts]);

  async function addHoliday(e: React.FormEvent) {
    e.preventDefault(); m.clear();
    const target = hAll ? null : scope || consulateId;
    if (!hAll && !target) return m.err("شعبه مشخص نیست.");
    setBusy(true);
    const r = await api("/api/admin/holidays", "POST", {consulateId: target, date: hDate, title: hTitle});
    setBusy(false);
    if (r.ok) {
      m.ok(r.d.affectedBookings ? `تعطیلی ثبت شد. ${r.d.affectedBookings} نوبت از قبل رزرو شده است و خودکار لغو نشد؛ پیگیری کنید.` : "تعطیلی ثبت شد.");
      setHTitle(""); loadHolidays(); loadAppts();
    } else m.err(r.d?.error || "ثبت نشد.");
  }
  async function delHoliday(id: string) {
    if (!confirm("این روز تعطیل حذف شود؟")) return;
    m.clear();
    const r = await api("/api/admin/holidays/" + id, "DELETE");
    r.ok ? (m.ok("حذف شد."), loadHolidays()) : m.err(r.d?.error || "حذف نشد.");
  }
  async function outcome(id: string, o: "ATTENDED" | "NO_SHOW") {
    m.clear(); setBusy(true);
    const r = await api("/api/admin/appointments/" + id, "PATCH", {outcome: o});
    setBusy(false);
    r.ok ? (m.ok(o === "ATTENDED" ? "حضور ثبت شد." : "عدم مراجعه ثبت شد."), loadAppts()) : (m.err(r.d?.error || "ثبت نشد."), loadAppts());
  }

  if (!canApprove && !canReview) return <Empty t="دسترسی ندارید." />;
  const branchPicker = isSuper && (
    <label>شعبه <select value={scope} onChange={(e) => setScope(e.target.value)}>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
  );
  return (
    <div className="adminPanel">
      {m.node}
      {canApprove && (
        <section aria-labelledby="hol-h">
          <div className="panelHead"><h3 id="hol-h">تعطیلات</h3></div>
          <form onSubmit={addHoliday} style={{display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end", marginBottom: 12}}>
            {branchPicker}
            <label>تاریخ (میلادی) <input type="date" required value={hDate} onChange={(e) => setHDate(e.target.value)} /></label>
            <label>عنوان <input required minLength={2} maxLength={100} value={hTitle} onChange={(e) => setHTitle(e.target.value)} /></label>
            {isSuper && <label><input type="checkbox" checked={hAll} onChange={(e) => setHAll(e.target.checked)} /> تعطیلی سراسری</label>}
            <button disabled={busy}>ثبت تعطیلی</button>
          </form>
          {!holidays ? <Loading /> : holidays.length === 0 ? <Empty /> : (
            <Table><thead><tr><th>شروع (محلی)</th><th>عنوان</th><th>دامنه</th><th /></tr></thead>
              <tbody>{holidays.map((h) => <tr key={h.id}><td>{dt(h.startsAt)}</td><td>{h.title}</td><td>{h.consulateId ? "شعبه" : "سراسری"}</td>
                <td><button onClick={() => delHoliday(h.id)}>حذف</button></td></tr>)}</tbody></Table>
          )}
          <p><small>نوبت‌های قبلاً رزروشده در روز تعطیل خودکار لغو نمی‌شوند؛ سیاست لغو/جابه‌جایی در سند تعریف نشده است.</small></p>
        </section>
      )}
      {canReview && (
        <section aria-labelledby="ap-h" style={{marginTop: 24}}>
          <div className="panelHead"><h3 id="ap-h">نوبت‌های روز: حضور و عدم مراجعه</h3></div>
          <div style={{display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12}}>
            {branchPicker}
            <label>روز <input type="date" value={day} onChange={(e) => setDay(e.target.value)} /></label>
          </div>
          {!appts ? <Loading /> : appts.length === 0 ? <Empty t="نوبتی برای این روز ثبت نشده است." /> : (
            <Table><thead><tr><th>کد</th><th>نام</th><th>ساعت</th><th>وضعیت</th><th>عملیات</th></tr></thead>
              <tbody>{appts.map((a) => (
                <tr key={a.id}><td dir="ltr">{a.reference}</td><td>{a.fullName}</td><td>{dt(a.startsAt)}</td><td>{STATUS_FA[a.status] ?? a.status}</td>
                  <td>
                    {a.status === "BOOKED" && <><button disabled={busy} onClick={() => outcome(a.id, "ATTENDED")}>حاضر</button> <button disabled={busy} onClick={() => outcome(a.id, "NO_SHOW")}>عدم مراجعه</button></>}
                    {a.status === "NO_SHOW" && canApprove && <button disabled={busy} onClick={() => outcome(a.id, "ATTENDED")}>اصلاح به حاضر</button>}
                  </td></tr>))}</tbody></Table>
          )}
          <p><small>عدم مراجعه فقط ۱۵ دقیقه پس از پایان نوبت ثبت می‌شود؛ اصلاح آن تا ۷ روز و فقط با مجوز تأیید. هیچ جریمهٔ خودکاری اعمال نمی‌شود. اگر زمان مجاز نرسیده باشد سرور پیام می‌دهد.</small></p>
        </section>
      )}
    </div>
  );
}
