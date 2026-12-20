import { useState } from "react";
import {
  Button,
  ConfirmDialog,
  DateText,
  DateRangeField,
  IconButton,
  ItemList,
  Panel,
  TextField,
  type RateSeason,
  type SeasonTone,
} from "@paryatech/ui";
import type { DateRange, Season } from "../supply";
import { validDates } from "./card-creation";
import { coverage, seasonTone } from "./matrix-model";
import { newId, ordinal } from "./model";

type DisplaySeason = Season & { tone?: SeasonTone };
const isInside = (a: DateRange, b: DateRange) => a.from >= b.from && a.to <= b.to;
const overlaps = (a: DateRange, b: DateRange) => a.from <= b.to && b.from <= a.to;

export function rangeErrors(seasons: Season[], validity: DateRange, allowOverride: boolean) {
  const errors: Record<string, string> = {};
  const rows = seasons.flatMap((season) =>
    season.ranges.map((range, index) => ({ season, range, key: season.id + ":" + index })),
  );
  for (const { season, range, key } of rows) {
    if (!validDates(range)) {
      errors[key] = "Enter a start and end date in order.";
      continue;
    }
    if (!isInside(range, validity)) {
      errors[key] = "Outside the card validity.";
      continue;
    }
    const other = rows.find((candidate) => {
      if (candidate.key === key || !validDates(candidate.range) || !overlaps(range, candidate.range))
        return false;
      if (!allowOverride || candidate.season.id === season.id) return true;
      return isInside(range, candidate.range) === isInside(candidate.range, range);
    });
    if (other) errors[key] = "Overlaps " + (other.season.name || "another period") + ".";
  }
  return errors;
}

export function SeasonsPanel({
  title,
  seasons,
  validity,
  editing,
  onChange,
  onRemove,
  onAdd,
  countPrices,
  allowOverride = true,
  itemLabel = "season",
}: {
  title: string;
  seasons: DisplaySeason[];
  validity: DateRange;
  editing: boolean;
  onChange: (seasons: DisplaySeason[]) => void;
  onRemove?: (id: string) => void;
  onAdd?: () => void;
  countPrices?: (id: string) => number;
  allowOverride?: boolean;
  itemLabel?: string;
}) {
  const [remove, setRemove] = useState<DisplaySeason | null>(null);
  const nameLabel = itemLabel[0].toUpperCase() + itemLabel.slice(1);
  const errors = rangeErrors(seasons, validity, allowOverride);
  const result = coverage(seasons, validity.from, validity.to);
  const drop = (id: string) =>
    onRemove ? onRemove(id) : onChange(seasons.filter((season) => season.id !== id));
  const update = (season: DisplaySeason) =>
    onChange(seasons.map((row) => (row.id === season.id ? season : row)));
  const legend: RateSeason[] = seasons.map((season) => {
    const override = allowOverride
      ? seasons.find(
          (other) =>
            other.id !== season.id &&
            season.ranges.some((range) =>
              other.ranges.some((base) => isInside(range, base) && !isInside(base, range)),
            ),
        )
      : undefined;
    return {
      ...season,
      tone: season.tone ?? seasonTone(season.name),
      note: override ? "Overrides " + override.name : undefined,
    };
  });
  return (
    <Panel
      id={itemLabel === "season" ? "card-seasons" : undefined}
      tabIndex={itemLabel === "season" ? -1 : undefined}
      title={title}
      meta={<span className="vendors-panel-meta">{result.covered} of {result.total} days covered</span>}
      padding={editing ? "default" : "none"}
      actions={
        editing ? (
          <Button
            variant="secondary"
            leadingIcon="plus"
            onClick={() =>
              onAdd ? onAdd() : onChange([...seasons, { id: newId(), name: "New " + itemLabel, ranges: [] }])
            }
          >
            Add {itemLabel}
          </Button>
        ) : undefined
      }
      footer={
        result.gaps.length || seasons.some(({ ranges }) => !ranges.length) || (!editing && Object.keys(errors).length) ? (
          <div className="vendors-stack vendors-warning">
            {!editing && seasons.flatMap((season) => season.ranges.map((_, index) => {
              const message = errors[season.id + ":" + index];
              return message ? <p key={season.id + ":" + index}>{season.name} · {message}</p> : null;
            }))}
            {seasons.filter(({ ranges }) => !ranges.length).map(({ id, name }) => (
              <p key={id}>{name} has no dates.</p>
            ))}
            {result.gaps.map((gap) => (
              <div className="vendors-range" key={gap.from}>
                Not covered <span><DateText value={gap.from} /> – <DateText value={gap.to} /></span>
              </div>
            ))}
          </div>
        ) : undefined
      }
    >
      {editing ? (
        <div>
          {seasons.map((season, index) => (
            <div key={season.id} className="vendors-season-row">
              <div className="vendors-season-name">
                <TextField
                  label={index === 0 ? nameLabel : <span className="vendors-visually-hidden">{nameLabel}</span>}
                  value={season.name}
                  onValueChange={(name) => update({ ...season, name })}
                  size="sm"
                  error={!season.name.trim() ? "Enter a name" : undefined}
                />
              </div>
              <div className="vendors-season-ranges">
                {season.ranges.map((range, index) => (
                  <div className="vendors-range" key={index} id={"range-" + season.id + "-" + index}>
                    <DateRangeField
                      label={season.name + " dates " + (index + 1)}
                      variant="compact"
                      value={range}
                      onValueChange={(value) =>
                        update({
                          ...season,
                          ranges: season.ranges.map((old, at) =>
                            at === index ? { from: value.from ?? "", to: value.to ?? "" } : old,
                          ),
                        })
                      }
                      error={errors[season.id + ":" + index]}
                    />
                    <IconButton
                      icon="x"
                      variant="ghost"
                      size="sm"
                      label={`Remove date range ${index + 1} for ${season.name}`}
                      onClick={() =>
                        update({ ...season, ranges: season.ranges.filter((_, at) => at !== index) })
                      }
                    />
                  </div>
                ))}
                <div>
                  <Button
                    variant="link"
                    size="sm"
                    onClick={() => update({ ...season, ranges: [...season.ranges, { from: "", to: "" }] })}
                  >
                    Add dates
                  </Button>
                </div>
              </div>
              <IconButton
                variant="ghost"
                size="sm"
                icon="trash"
                label={"Remove " + season.name}
                onClick={() => {
                  if (countPrices?.(season.id)) setRemove(season);
                  else drop(season.id);
                }}
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="vendors-panel-fields">
            <ItemList aria-label={title} items={legend.map((period) => {
              const days = period.ranges?.reduce((sum, { from, to }) => sum + ordinal(to) - ordinal(from) + 1, 0) ?? 0;
              const unit = itemLabel === "season" ? "night" : "day";
              return {
                id: period.id,
                label: period.name,
                value: days ? days + " " + unit + (days === 1 ? "" : "s") : undefined,
                meta: <span className="vendors-range">
                  {period.ranges?.map(({ from, to }) => (
                    <span key={from} className="vendors-validity"><DateText value={from} /> – <DateText value={to} /></span>
                  ))}
                  {period.note && <span>{period.note}</span>}
                </span>,
              };
            })} />

        </div>
      )}
      {remove && (
        <ConfirmDialog
          open
          title={"Remove " + remove.name + " and its " + countPrices?.(remove.id) + " prices?"}
          confirmLabel={"Remove " + itemLabel}
          description="The prices will be removed when you save."
          onConfirm={() => {
            drop(remove.id);
            setRemove(null);
          }}
          onOpenChange={(open) => {
            if (!open) setRemove(null);
          }}
        />
      )}
    </Panel>
  );
}
