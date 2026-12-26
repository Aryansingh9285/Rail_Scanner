# Rail data

`stations.json` is from [datameet/railways](https://github.com/datameet/railways)
under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The train
master and ordered timetable stops in `trains.json` and `schedules.json` are
adapted from [prasenjit-27/Indian-Railway-Data](https://github.com/prasenjit-27/Indian-Railway-Data),
which declares an MIT license. Data source revisions and known validation
warnings are recorded in [`railways-source.json`](./railways-source.json) and
[`train-source.json`](./train-source.json).

Run `npm run data:update` to refresh all three DataMeet snapshot files. To use
the selected train dataset, run `npm run trains:update` afterward. The train
update validates station references, preserves the existing DataMeet-derived
line geometries by train number, and records the source commit plus quality
warnings. Run `npm run build:lines` and the database seeding commands afterward.

The selected train repository was published on August 30, 2026, but does not
document the timetable's effective date. It matches 5,208 train numbers but
contains known issues: 692 route endpoint mismatches, all route distances set
to zero, and 22,508 stops with no arrival or departure time. The line
geometries are still from the historical DataMeet dataset. Do not treat this
as an authoritative or verified current timetable.

The preserved line geometries and station directory are from DataMeet's 2016
dataset. Neither source publishes per-record effective dates, and a 20-train
comparison against the current official timetable was not completed. Verify
train and route details against an up-to-date official source before relying
on them for passenger decisions.

Generate the simplified line feature collection with `npm run build:lines`.
