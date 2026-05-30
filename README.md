# animus-subject-openalex-institutions

OpenAlex institutions subject backend plugin for Animus.

This plugin uses the public OpenAlex Institutions API to expose universities, research organizations, and other affiliations as Animus subjects.

## Usage

```sh
animus plugin install launchapp-dev/animus-subject-openalex-institutions
```

Optional environment:

- `OPENALEX_INSTITUTION_SEARCH`: institution search query, default `Stanford University`
- `OPENALEX_API_URL`: API base URL, default `https://api.openalex.org`
- `OPENALEX_INSTITUTION_FILTER`: optional OpenAlex institutions filter expression
- `OPENALEX_INSTITUTION_SORT`: optional OpenAlex institutions sort expression
- `OPENALEX_INSTITUTION_LOCAL_QUERY`: local post-fetch text filter
- `OPENALEX_INSTITUTION_LIMIT`: max institutions from 1 to 100, default `25`
- `OPENALEX_MAILTO`: optional contact email sent to the OpenAlex polite pool

## Development

```sh
npm ci
npm run typecheck
npm test
npm run build
npm run manifest
```
