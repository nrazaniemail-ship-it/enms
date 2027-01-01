import type {\n  BaseRecord,\n  CreateParams,\n  CustomParams,\n  DataProvider,\n  DeleteOneParams,\n  GetManyParams,\n  GetOneParams,\n  UpdateParams,\n} from "@refinedev/core";
import { api } from "./api";

/**
 * Single HTTP adapter for Refine resources.
 * Resource identifiers stay stable in the UI while this map owns backend URLs.
 */
const RESOURCE_ENDPOINTS: Record<string, string> = {
  projects: "/v1/projects",
  standards: "/v1/standards",
  bills: "/v1/bills",
  users: "/v1/users",
  boundaries: "/v1/enpi/boundaries",
  definitions: "/v1/enpi/definitions",
  baselines: "/v1/enpi/baselines",
  "user-needs": "/v1/enpi/user-needs",
  variables: "/v1/enpi/variables",
  events: "/v1/enpi/events",
  "data-quality": "/v1/enpi/data-quality",
  flows: "/v1/enpi/flows",
  "monitoring-reports": "/v1/enpi/monitoring/reports",
  "value-entries": "/v1/value/entries",
};

const endpointFor = (resource: string) => RESOURCE_ENDPOINTS[resource] ?? `/v1/${resource}`;

async function readResponse(response: Response): Promise<unknown> {
  if (response.status === 204) return null;
  const body = await response.json().catch(() => null) as unknown;
  if (!response.ok) {
    const detail = body && typeof body === "object" && "detail" in body
      ? String((body as { detail: unknown }).detail)
      : response.statusText;
    throw Object.assign(new Error(detail || `HTTP ${response.status}`), { statusCode: response.status });
  }
  return body;
}

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" ? value as Record<string, unknown> : {};

type GetOneInput = Parameters<NonNullable<DataProvider["getOne"]>>[0];
type GetManyInput = Parameters<NonNullable<DataProvider["getMany"]>>[0];
type CreateInput = Parameters<NonNullable<DataProvider["create"]>>[0];
type UpdateInput = Parameters<NonNullable<DataProvider["update"]>>[0];
type DeleteOneInput = Parameters<NonNullable<DataProvider["deleteOne"]>>[0];
type CustomInput = Parameters<NonNullable<DataProvider["custom"]>>[0];

const dataProvider: DataProvider = {
  getApiUrl: () => import.meta.env.VITE_API_BASE_URL ?? "",

  getList: async (params) => {
    const query = new URLSearchParams();
    const page = params.pagination?.currentPage ?? 1;
    const pageSize = params.pagination?.pageSize;
    if (params.pagination?.mode !== "off" && pageSize) {
      query.set("offset", String((page - 1) * pageSize));
      query.set("limit", String(pageSize));
    }
    params.sorters?.forEach((sorter) => {
      query.set("sort", `${sorter.field}:${sorter.order}`);
    });
    params.filters?.forEach((filter) => {
      if ("field" in filter && "value" in filter) {
        query.set(String(filter.field), String(filter.value));
      }
    });
    const suffix = query.size ? `?${query.toString()}` : "";
    const response = await api(`${endpointFor(params.resource)}${suffix}`);
    const body = await readResponse(response);
    const rows = Array.isArray(body)
      ? body
      : Array.isArray(asRecord(body).data) ? asRecord(body).data as unknown[] : [];
    const totalHeader = response.headers.get("X-Total-Count");
    const total = totalHeader ? Number(totalHeader) : Number(asRecord(body).total ?? rows.length);
    return { data: rows, total: Number.isFinite(total) ? total : rows.length };
  },

  getOne: async <TData extends BaseRecord = BaseRecord>(params: GetOneParams) => {\n    const { resource, id } = params;
    const response = await api(`${endpointFor(resource)}/${encodeURIComponent(String(id))}`);
    return { data: await readResponse(response) as TData };
  },

  getMany: async <TData extends BaseRecord = BaseRecord>(params: GetManyParams) => {\n    const { resource, ids } = params;
    const data = await Promise.all(ids.map(async (id) => {
      const response = await api(`${endpointFor(resource)}/${encodeURIComponent(String(id))}`);
      return await readResponse(response) as TData;
    }));
    return { data };
  },

  create: async <TData extends BaseRecord = BaseRecord, TVariables = {}>(params: CreateParams<TVariables>) => {\n    const { resource, variables } = params;
    const response = await api(endpointFor(resource), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(variables),
    });
    return { data: await readResponse(response) as TData };
  },

  update: async <TData extends BaseRecord = BaseRecord, TVariables = {}>(params: UpdateParams<TVariables>) => {\n    const { resource, id, variables } = params;
    const response = await api(`${endpointFor(resource)}/${encodeURIComponent(String(id))}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(variables),
    });
    return { data: await readResponse(response) as TData };
  },

  deleteOne: async <TData extends BaseRecord = BaseRecord, TVariables = {}>(params: DeleteOneParams<TVariables>) => {\n    const { resource, id } = params;
    const response = await api(`${endpointFor(resource)}/${encodeURIComponent(String(id))}`, { method: "DELETE" });
    return { data: (await readResponse(response) ?? { id }) as TData };
  },

  custom: async <TData extends BaseRecord = BaseRecord, TQuery = unknown, TPayload = unknown>(params: CustomParams<TQuery, TPayload>) => {\n    const { url, method, payload, query, headers } = params;
    const target = new URL(url, window.location.origin);
    Object.entries(query ?? {}).forEach(([key, value]) => {
      if (value !== undefined && value !== null) target.searchParams.set(key, String(value));
    });
    const response = await api(`${target.pathname}${target.search}`, {
      method: method.toUpperCase(),
      headers: { ...(headers ?? {}), ...(payload ? { "Content-Type": "application/json" } : {}) },
      body: payload ? JSON.stringify(payload) : undefined,
    });
    return { data: await readResponse(response) as TData };
  },
};

export default dataProvider;
