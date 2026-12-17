import type {Metadata} from 'next';import {pageMetadata} from '@/lib/seo';import {getT} from '@/lib/i18n/server';import HomeClient from '@/components/HomeClient';
export const dynamic='force-dynamic';
export async function generateMetadata():Promise<Metadata>{const {t}=await getT();return pageMetadata('/',{title:t('ACMS | سامانه مدیریت خدمات کنسولی افغانستان'),description:t('ثبت درخواست آنلاین، پیگیری پرونده و مشاهده‌ی تعرفه‌های خدمات کنسولی افغانستان.')})}
export default async function Page(){return <HomeClient/>;}
