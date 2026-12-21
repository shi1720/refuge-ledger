# Refuge Ledger

Refuge Ledger helps volunteer grounds teams check how much meadow area a draft
maintenance calendar leaves as refuge. Enter patch areas, starting conditions and
proposed cut or return dates. Supply the refuge floor agreed with the site
steward. Review the lowest possible area on each changed day and print or export
the result for the crew.

## Use it

- Open the [public example](https://shi1720.github.io/refuge-ledger/), then
  replace the example site, patches and proposed dates.
- Review a changed plan with **Check schedule**. CSV exports contain both the
  lowest possible area and the end-of-day area, alongside the affected patches.
- Save a plan as JSON to open it later or share with a steward. No account,
  telemetry, location collection, backend or paid service is needed.

To run from source:

```sh
python3 -m http.server 8975 --bind 127.0.0.1
node --test
```

Open http://127.0.0.1:8975. Python is needed only for local static hosting. The
tests cover the sample arithmetic, same-day cut and return order, exact floor
comparison, invalid records, duplicate names/actions and CSV handling.

## What the numbers mean

The example is fictional. It has 260 m² across three patches, and a 55% refuge
floor chosen only for demonstration. A cut removes a patch from the refuge
area. A return adds it back after an on-site determination that it qualifies
again. The ledger never assigns a recovery interval. With only dates, a cut
may happen before a return on the same day. The review shows that conservative
minimum separately from the end-of-day total. A return-only day may still be
flagged when the day begins below the floor.

Read the [Xerces Society’s habitat management guidance](https://xerces.org/pollinator-conservation/habitat-restoration/management)
for the conservation context behind managing some areas at different times. A
steward or local conservation adviser sets the intended threshold, scheduling
rules and what qualifies as refuge for a specific site. Areas must be entered
without overlap. This tool does not infer species presence or measure a
conservation outcome.

## Planned field trial

The existing application is a working demonstration. The proposed grant would
fund a separate supervised trial at up to two candidate meadow sites, bilingual
printable materials, durable patch labels, a measured usability check, and a
revised public release. Site participation is pending permission.
