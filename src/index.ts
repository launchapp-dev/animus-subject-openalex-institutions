import { definePlugin, PluginKind, type Subject, type SubjectBackend, type SubjectListParams, type SubjectStatus } from "@launchapp-dev/animus-plugin-sdk";

const NAME = "animus-subject-openalex-institutions";
const VERSION = "0.1.0";
const SUBJECT_KIND = "openalex.institution";
const DEFAULT_API_URL = "https://api.openalex.org";
const DEFAULT_SEARCH = "Stanford University";

interface Config {
  apiUrl: string;
  search: string;
  filter?: string;
  sort?: string;
  mailto?: string;
  localQuery?: string;
  limit: number;
}

interface OpenAlexInstitution {
  id?: string;
  ror?: string | null;
  display_name?: string;
  country_code?: string | null;
  type?: string | null;
  homepage_url?: string | null;
  image_url?: string | null;
  image_thumbnail_url?: string | null;
  display_name_acronyms?: string[];
  display_name_alternatives?: string[];
  works_count?: number;
  cited_by_count?: number;
  summary_stats?: { h_index?: number; i10_index?: number; "2yr_mean_citedness"?: number };
  geo?: {
    city?: string | null;
    geonames_city_id?: string | null;
    region?: string | null;
    country_code?: string | null;
    country?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  };
  lineage?: string[];
  ids?: Record<string, string | number | null | undefined>;
  counts_by_year?: Array<{ year?: number; works_count?: number; cited_by_count?: number }>;
  works_api_url?: string;
  created_date?: string;
  updated_date?: string;
}

interface OpenAlexListResponse {
  meta?: { count?: number; per_page?: number; page?: number; next_cursor?: string };
  results?: OpenAlexInstitution[];
}

function optionalEnv(name: string): string | undefined {
  const raw = process.env[name]?.trim();
  return raw === "" ? undefined : raw;
}

function normalizeBaseUrl(raw: string | undefined, fallback: string): string {
  return (raw ?? fallback).replace(/\/+$/, "");
}

function readPositiveInt(raw: string | undefined, fallback: number, max: number): number {
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value < 1) return fallback;
  return Math.min(value, max);
}

function readConfig(): Config {
  return {
    apiUrl: normalizeBaseUrl(optionalEnv("OPENALEX_API_URL"), DEFAULT_API_URL),
    search: optionalEnv("OPENALEX_INSTITUTION_SEARCH") ?? optionalEnv("OPENALEX_SEARCH") ?? DEFAULT_SEARCH,
    filter: optionalEnv("OPENALEX_INSTITUTION_FILTER") ?? optionalEnv("OPENALEX_FILTER"),
    sort: optionalEnv("OPENALEX_INSTITUTION_SORT") ?? optionalEnv("OPENALEX_SORT"),
    mailto: optionalEnv("OPENALEX_MAILTO"),
    localQuery: optionalEnv("OPENALEX_INSTITUTION_LOCAL_QUERY") ?? optionalEnv("OPENALEX_LOCAL_QUERY"),
    limit: readPositiveInt(optionalEnv("OPENALEX_INSTITUTION_LIMIT") ?? optionalEnv("OPENALEX_LIMIT"), 25, 100),
  };
}

function encodePart(value: string): string {
  return encodeURIComponent(value);
}

function decodePart(value: string): string {
  return decodeURIComponent(value);
}

function normalizeLabelValue(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "unknown";
}

function institutionId(institution: OpenAlexInstitution): string {
  return institution.id ?? "";
}

function shortInstitutionId(id: string): string {
  return id.replace(/^https?:\/\/openalex\.org\//, "");
}

function institutionSubjectId(id: string): string {
  return `${SUBJECT_KIND}:${encodePart(id)}`;
}

function parseInstitutionSubjectId(id: string): string {
  const raw = id.startsWith(`${SUBJECT_KIND}:`) ? id.slice(`${SUBJECT_KIND}:`.length) : id;
  const value = decodePart(raw).trim();
  if (!value) throw new Error(`expected id '${SUBJECT_KIND}:<openalex-institution-id>', got '${id}'`);
  return value;
}

function toIso(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const millis = Date.parse(value);
  return Number.isFinite(millis) ? new Date(millis).toISOString() : undefined;
}

function titleFromInstitution(institution: OpenAlexInstitution): string {
  return institution.display_name || shortInstitutionId(institutionId(institution));
}

function locationFromInstitution(institution: OpenAlexInstitution): string | undefined {
  return [institution.geo?.city, institution.geo?.region, institution.geo?.country].filter(Boolean).join(", ") || institution.country_code || undefined;
}

function nativeStatus(institution: OpenAlexInstitution): string {
  return institution.type ? normalizeLabelValue(institution.type) : "institution";
}

function statusFromInstitution(institution: OpenAlexInstitution): SubjectStatus {
  return institutionId(institution) && titleFromInstitution(institution) ? "done" : "ready";
}

function priorityFromInstitution(institution: OpenAlexInstitution): number {
  const cited = institution.cited_by_count ?? 0;
  if (cited >= 10000000) return 1;
  if (cited >= 1000000) return 2;
  if ((institution.works_count ?? 0) > 0) return 3;
  return 4;
}

function labelsFromInstitution(config: Config, institution: OpenAlexInstitution): string[] {
  const labels = new Set<string>(["openalex", "institution", nativeStatus(institution)]);
  if (config.search) labels.add(`search:${normalizeLabelValue(config.search)}`);
  if (institution.type) labels.add(`type:${normalizeLabelValue(institution.type)}`);
  if (institution.ror) labels.add("ror");
  const country = institution.country_code ?? institution.geo?.country_code;
  if (country) labels.add(`country:${normalizeLabelValue(country)}`);
  if (institution.geo?.region) labels.add(`region:${normalizeLabelValue(institution.geo.region)}`);
  if (institution.geo?.city) labels.add(`city:${normalizeLabelValue(institution.geo.city)}`);
  return [...labels];
}

function descriptionFromInstitution(institution: OpenAlexInstitution): string {
  const stats = [`works:${institution.works_count ?? 0}`, `citations:${institution.cited_by_count ?? 0}`];
  const hIndex = institution.summary_stats?.h_index === undefined ? undefined : `h-index:${institution.summary_stats.h_index}`;
  return [locationFromInstitution(institution), ...stats, hIndex].filter(Boolean).join(" | ");
}

function subjectFromInstitution(config: Config, institution: OpenAlexInstitution, fetchedAt = new Date().toISOString()): Subject {
  const id = institutionId(institution);
  return {
    id: institutionSubjectId(id),
    kind: SUBJECT_KIND,
    title: titleFromInstitution(institution),
    description: descriptionFromInstitution(institution),
    status: statusFromInstitution(institution),
    created_at: toIso(institution.created_date) ?? fetchedAt,
    updated_at: toIso(institution.updated_date) ?? fetchedAt,
    labels: labelsFromInstitution(config, institution),
    assignee: institution.geo?.country || institution.country_code || undefined,
    url: institution.homepage_url || id || undefined,
    native_status: nativeStatus(institution),
    priority: priorityFromInstitution(institution),
    custom: {
      openalex_id: id,
      short_id: shortInstitutionId(id),
      ror: institution.ror,
      country_code: institution.country_code,
      type: institution.type,
      homepage_url: institution.homepage_url,
      image_url: institution.image_url,
      image_thumbnail_url: institution.image_thumbnail_url,
      display_name_acronyms: institution.display_name_acronyms,
      display_name_alternatives: institution.display_name_alternatives,
      works_count: institution.works_count,
      cited_by_count: institution.cited_by_count,
      summary_stats: institution.summary_stats,
      geo: institution.geo,
      lineage: institution.lineage,
      ids: institution.ids,
      counts_by_year: institution.counts_by_year,
      works_api_url: institution.works_api_url,
      raw: institution,
    },
  };
}

function matchesConfiguredFilters(config: Config, institution: OpenAlexInstitution): boolean {
  if (!config.localQuery) return true;
  const needle = config.localQuery.toLowerCase();
  const haystack = [
    institution.id,
    institution.ror,
    institution.display_name,
    institution.type,
    institution.country_code,
    institution.homepage_url,
    institution.display_name_acronyms?.join(" "),
    institution.display_name_alternatives?.join(" "),
    institution.geo?.city,
    institution.geo?.region,
    institution.geo?.country,
    Object.values(institution.ids ?? {}).join(" "),
  ].join(" ").toLowerCase();
  return haystack.includes(needle);
}

function matchesFilters(config: Config, institution: OpenAlexInstitution, params: SubjectListParams): boolean {
  if (!institutionId(institution) || !matchesConfiguredFilters(config, institution)) return false;
  const subject = subjectFromInstitution(config, institution);
  if (params.status && params.status.length > 0 && !params.status.includes(subject.status)) return false;
  if (params.assignee && params.assignee.length > 0 && (!subject.assignee || !params.assignee.includes(subject.assignee))) return false;
  const labels = new Set(subject.labels ?? []);
  if (params.labels_all && !params.labels_all.every((label) => labels.has(label))) return false;
  if (params.labels_any && params.labels_any.length > 0 && !params.labels_any.some((label) => labels.has(label))) return false;
  if (params.updated_since && new Date(subject.updated_at) < new Date(params.updated_since)) return false;
  return true;
}

function listLimit(params: SubjectListParams, fallback: number): number {
  const value = params.limit;
  if (value === undefined || !Number.isFinite(value) || value < 1) return fallback;
  return Math.min(Math.trunc(value), fallback);
}

class OpenAlexInstitutionsClient {
  constructor(private readonly config: Config) {}

  async requestJson<T>(path: string, query: Record<string, string | number | undefined> = {}): Promise<T> {
    const url = new URL(`${this.config.apiUrl}${path}`);
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
    if (this.config.mailto) url.searchParams.set("mailto", this.config.mailto);
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": `${NAME}/${VERSION} (https://github.com/launchapp-dev/${NAME}; mailto:opensource@launchapp.dev)`,
      },
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`OpenAlex API ${response.status} ${response.statusText}: ${text.slice(0, 500)}`);
    return JSON.parse(text) as T;
  }

  async list(limit = this.config.limit): Promise<OpenAlexInstitution[]> {
    const payload = await this.requestJson<OpenAlexListResponse>("/institutions", {
      search: this.config.search,
      filter: this.config.filter,
      sort: this.config.sort,
      per_page: limit,
    });
    return payload.results ?? [];
  }

  async get(id: string): Promise<OpenAlexInstitution> {
    return this.requestJson<OpenAlexInstitution>(`/institutions/${encodePart(shortInstitutionId(id))}`);
  }
}

function buildBackend(): SubjectBackend {
  let cached: { client: OpenAlexInstitutionsClient; config: Config } | null = null;
  const runtime = (): { client: OpenAlexInstitutionsClient; config: Config } => {
    if (!cached) {
      const config = readConfig();
      cached = { client: new OpenAlexInstitutionsClient(config), config };
    }
    return cached;
  };
  return {
    async list(params) {
      const { client, config } = runtime();
      const records = await client.list(listLimit(params, config.limit));
      return {
        subjects: records.filter((record) => matchesFilters(config, record, params)).map((record) => subjectFromInstitution(config, record)),
        next_cursor: null,
        fetched_at: new Date().toISOString(),
      };
    },
    async get(params) {
      const { client, config } = runtime();
      return subjectFromInstitution(config, await client.get(parseInstitutionSubjectId(params.id)));
    },
    schema() {
      return {
        kinds: [SUBJECT_KIND],
        status_values: ["ready", "in-progress", "blocked", "done", "cancelled"],
        supports_watch: false,
        supports_create: false,
        supports_pagination: false,
        native_status_values: ["institution", "education", "healthcare", "company", "archive", "nonprofit", "government", "facility", "other"],
        status_dispatch_hints: [{ native_status: "education", status: "done" }],
        custom_fields: ["openalex_id", "short_id", "ror", "country_code", "type", "homepage_url", "image_url", "image_thumbnail_url", "display_name_acronyms", "display_name_alternatives", "works_count", "cited_by_count", "summary_stats", "geo", "lineage", "ids", "counts_by_year", "works_api_url", "raw"],
      };
    },
    async health() {
      try {
        const { client } = runtime();
        await client.list(1);
        return { status: "healthy", uptime_ms: null, memory_usage_bytes: null, last_error: null };
      } catch (err) {
        return { status: "unhealthy", uptime_ms: null, memory_usage_bytes: null, last_error: String(err) };
      }
    },
  };
}

export {
  OpenAlexInstitutionsClient,
  descriptionFromInstitution,
  institutionId,
  institutionSubjectId,
  labelsFromInstitution,
  listLimit,
  locationFromInstitution,
  matchesConfiguredFilters,
  matchesFilters,
  nativeStatus,
  parseInstitutionSubjectId,
  priorityFromInstitution,
  shortInstitutionId,
  statusFromInstitution,
  subjectFromInstitution,
  titleFromInstitution,
  toIso,
};

const plugin = definePlugin({
  kind: PluginKind.SubjectBackend,
  name: NAME,
  version: VERSION,
  description: "OpenAlex institutions subject backend plugin for Animus",
  subject_kinds: [SUBJECT_KIND],
  env_required: [
    { name: "OPENALEX_INSTITUTION_SEARCH", description: `Optional OpenAlex institution search query. Defaults to ${DEFAULT_SEARCH}.`, required: false },
    { name: "OPENALEX_API_URL", description: `Optional OpenAlex API base URL. Defaults to ${DEFAULT_API_URL}.`, required: false },
    { name: "OPENALEX_INSTITUTION_FILTER", description: "Optional OpenAlex institutions filter expression.", required: false },
    { name: "OPENALEX_INSTITUTION_SORT", description: "Optional OpenAlex institutions sort expression.", required: false },
    { name: "OPENALEX_INSTITUTION_LOCAL_QUERY", description: "Optional local text query applied to institutions after fetch.", required: false },
    { name: "OPENALEX_INSTITUTION_LIMIT", description: "Optional maximum institution count from 1 to 100. Defaults to 25.", required: false },
    { name: "OPENALEX_MAILTO", description: "Optional contact email sent to OpenAlex polite pool.", required: false },
  ],
  impl: buildBackend(),
});

function isDirectRun(): boolean {
  const entry = process.argv[1] ?? "";
  return entry.endsWith("index.cjs") || entry.endsWith("index.js") || entry.endsWith(NAME);
}

if (isDirectRun()) {
  plugin.run().catch((err) => {
    process.stderr.write(`[${NAME}] fatal: ${String(err)}\n`);
    process.exit(1);
  });
}
