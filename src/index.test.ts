import { describe, expect, it } from "vitest";
import {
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
} from "./index";

const config = {
  apiUrl: "https://api.openalex.org",
  search: "Stanford University",
  limit: 25,
};

const institution = {
  id: "https://openalex.org/I97018004",
  ror: "https://ror.org/00f54p054",
  display_name: "Stanford University",
  country_code: "US",
  type: "education",
  homepage_url: "https://www.stanford.edu",
  image_url: "https://example.org/stanford.jpg",
  image_thumbnail_url: "https://example.org/stanford-thumb.jpg",
  display_name_acronyms: ["SU"],
  display_name_alternatives: ["Leland Stanford Junior University", "Universidad Stanford"],
  works_count: 521030,
  cited_by_count: 85277520,
  summary_stats: { h_index: 2462, i10_index: 651116, "2yr_mean_citedness": 5.95 },
  geo: {
    city: "Stanford",
    geonames_city_id: "5398563",
    region: "California",
    country_code: "US",
    country: "United States",
    latitude: 37.42411,
    longitude: -122.16608,
  },
  lineage: ["https://openalex.org/I97018004"],
  ids: {
    openalex: "https://openalex.org/I97018004",
    ror: "https://ror.org/00f54p054",
    wikidata: "https://www.wikidata.org/entity/Q41506",
  },
  counts_by_year: [{ year: 2025, works_count: 12000, cited_by_count: 900000 }],
  works_api_url: "https://api.openalex.org/works?filter=institutions.id:I97018004",
  created_date: "2016-06-24",
  updated_date: "2026-05-30T06:00:47Z",
};

describe("OpenAlex institution helpers", () => {
  it("builds ids", () => {
    expect(institutionId(institution)).toBe("https://openalex.org/I97018004");
    expect(shortInstitutionId(institution.id)).toBe("I97018004");
    expect(institutionSubjectId(institution.id)).toBe("openalex.institution:https%3A%2F%2Fopenalex.org%2FI97018004");
    expect(parseInstitutionSubjectId("openalex.institution:https%3A%2F%2Fopenalex.org%2FI97018004")).toBe(institution.id);
    expect(parseInstitutionSubjectId("I97018004")).toBe("I97018004");
  });

  it("maps institutions to subjects", () => {
    const subject = subjectFromInstitution(config, institution, "2026-05-30T08:00:00Z");
    expect(subject.id).toBe("openalex.institution:https%3A%2F%2Fopenalex.org%2FI97018004");
    expect(subject.kind).toBe("openalex.institution");
    expect(subject.title).toBe("Stanford University");
    expect(subject.status).toBe("done");
    expect(subject.native_status).toBe("education");
    expect(subject.assignee).toBe("United States");
    expect(subject.url).toBe("https://www.stanford.edu");
    expect(subject.priority).toBe(1);
    expect(subject.custom?.short_id).toBe("I97018004");
    expect(subject.custom?.ror).toBe("https://ror.org/00f54p054");
  });

  it("extracts institution fields", () => {
    expect(titleFromInstitution(institution)).toBe("Stanford University");
    expect(locationFromInstitution(institution)).toBe("Stanford, California, United States");
    expect(descriptionFromInstitution(institution)).toBe("Stanford, California, United States | works:521030 | citations:85277520 | h-index:2462");
    expect(nativeStatus(institution)).toBe("education");
    expect(nativeStatus({ ...institution, type: "Nonprofit" })).toBe("nonprofit");
    expect(statusFromInstitution({})).toBe("ready");
    expect(priorityFromInstitution({ ...institution, cited_by_count: 1200000 })).toBe(2);
    expect(priorityFromInstitution({ ...institution, cited_by_count: 10 })).toBe(3);
    expect(priorityFromInstitution({ ...institution, works_count: 0, cited_by_count: 0 })).toBe(4);
  });

  it("labels and filters institutions", () => {
    expect(labelsFromInstitution(config, institution)).toEqual([
      "openalex",
      "institution",
      "education",
      "search:stanford-university",
      "type:education",
      "ror",
      "country:us",
      "region:california",
      "city:stanford",
    ]);
    expect(matchesConfiguredFilters({ ...config, localQuery: "california" }, institution)).toBe(true);
    expect(matchesConfiguredFilters({ ...config, localQuery: "does-not-match" }, institution)).toBe(false);
    expect(matchesFilters(config, institution, { labels_all: ["openalex", "ror"] })).toBe(true);
  });

  it("normalizes timestamps and limits", () => {
    expect(toIso("2016-06-24")).toBe("2016-06-24T00:00:00.000Z");
    expect(toIso(undefined)).toBeUndefined();
    expect(listLimit({ limit: 5 }, 25)).toBe(5);
    expect(listLimit({ limit: 200 }, 25)).toBe(25);
  });
});
