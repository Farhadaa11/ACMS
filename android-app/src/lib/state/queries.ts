import { useResource } from './useResource';
import { QK } from './cache';
import { getMyAccount, type AccountSnapshot } from '../api/account';
import { listMyApplications, type ApplicationsPage } from '../api/applications';
import { fetchServiceCatalog, type ConsularService } from '../api/serviceCatalog';
import { getCitizenMessages, type CitizenMessagesResponse } from '../api/messages';

/** Citizen account (profile summary + messages). */
export const useAccount = (enabled = true) => useResource<AccountSnapshot>(QK.account, getMyAccount, { enabled, pollMs: 30_000 });
/** Mobile-only citizen message feed, kept separate from the full account payload. */
export const useCitizenMessages = (enabled = true) => useResource<CitizenMessagesResponse>(QK.messages, getCitizenMessages, { enabled, pollMs: 15_000, isEmpty: (d) => d.items.length === 0 });
/** Citizen's applications (server-paginated, owner-scoped). */
export const useMyApplications = (page = 1, q = '', pageSize = 20) =>
  useResource<ApplicationsPage>(QK.apps(page, q), () => listMyApplications({ page, q, pageSize }), { pollMs: 15_000, isEmpty: (d) => d.items.length === 0 });
/** Active consular services from the real catalog. */
export const useServices = () =>
  useResource<ConsularService[]>(QK.services, async () => (await fetchServiceCatalog()).filter((s) => s.active !== false), { staleMs: 5 * 60_000, isEmpty: (d) => d.length === 0 });
