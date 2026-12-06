import type {Metadata} from 'next';import HomeClient from '@/components/HomeClient';import {pageMetadata,siteBase} from '@/lib/seo';import {orgLd,safeJsonLd} from '@/lib/seo-core';import {getT} from '@/lib/i18n/server';
export const dynamic='force-dynamic';
export async function generateMetadata():Promise<Metadata>{const {t}=await getT();return pageMetadata('/',{title:t('ACMS | سامانه مدیریت خدمات کنسولی افغانستان'),description:t('ثبت درخواست آنلاین، پیگیری پرونده و مشاهده‌ی تعرفه‌های خدمات کنسولی افغانستان.')})}
export default async function Page(){const {url,setting}=await siteBase();const webAppUrl=(setting?.siteUrl||process.env.APP_URL)?url:undefined;
 return <><script type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(orgLd(url,setting?.siteName||'سفارت افغانستان'))}}/><HomeClient webAppUrl={webAppUrl}/></>}
