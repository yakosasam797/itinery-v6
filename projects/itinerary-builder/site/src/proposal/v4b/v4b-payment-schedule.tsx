import { useState } from "react";
import { Button, ConfirmDialog, DataTable, DateField, Icon, IconButton, Menu, Money, MoneyField, Panel, SegmentedControl, SelectField, TextField, type DataTableColumn } from "@paryatech/ui";
import { addDays, isCivilDate } from "../../supply/dates";
import { useDraft } from "../l-panels";
import type { OperationalProposal } from "../l-types";
import { uid } from "../model";
import type { DueRule, PaymentIssue, PaymentPlan, PaymentSchedule, PaymentStep, ProposalTier } from "./contracts";
import { paymentDateText } from "./payment-resolve";
import { calculatePaymentPlan, defaultSchedule } from "./payment-schedule";
import { tiersOf } from "./tiers-model";
import { isVariantE, isVariantJ, isVariantR } from "../variant";
import { familyPrices } from "../v4e/family-prices";

const rules: { value: DueRule["kind"]; label: string }[] = [
  { value: "on-acceptance", label: "When they accept" },
  { value: "after-acceptance", label: "Days after acceptance" },
  { value: "before-travel", label: "Days before travel" },
  { value: "date", label: "On a date" },
];

function DueField({ label, rule, start, onChange, disabled, error, passed = false }: { label: string; rule: DueRule; start: string; onChange: (rule: DueRule) => void; disabled: boolean; error?: string;
  /** V4 · J: the trip dates have passed, so the step is due on acceptance whatever its rule; never print a past date. */
  passed?: boolean }) {
  const choose = (kind: DueRule["kind"]) => {
    if (kind === "on-acceptance") onChange({ kind });
    else if (kind === "date") onChange({ kind, date: start });
    else onChange({ kind, days: kind === "after-acceptance" ? 3 : 7 });
  };
  const date = rule.kind === "date" ? rule.date : rule.kind === "before-travel" && Number.isInteger(rule.days) ? addDays(start, -rule.days) : "";
  const hasDays = rule.kind === "after-acceptance" || rule.kind === "before-travel";
  const options = hasDays ? rules.map((option) => option.value === rule.kind ? {
    ...option, label: `${rule.days === 1 ? "day" : "days"} ${rule.kind === "before-travel" ? "before travel" : "after acceptance"}`,
  } : option) : rules;
  return <div className="v4b-due">
    <div className="v4b-due-controls" data-has-days={hasDays || undefined}>
      {hasDays && <TextField label={<>Days<span className="v4b-announcement"> · {label}</span></>} type="number" min={1}
        max={rule.kind === "after-acceptance" ? 60 : 365} value={rule.days || ""} disabled={disabled} error={error}
        onValueChange={(value) => onChange({ ...rule, days: Number(value) })} />}
      <SelectField label={<>Due<span className="v4b-announcement"> · {label}</span></>} options={options} value={rule.kind} disabled={disabled} error={rule.kind === "on-acceptance" ? error : undefined} onValueChange={(kind) => choose(kind as DueRule["kind"])} />
    </div>
    {rule.kind === "date" && <DateField label="Due date" aria-label={`Due date · ${label}`} value={rule.date} disabled={disabled} error={error} onValueChange={(date) => onChange({ ...rule, date })} />}
    <p className="v4b-muted">{passed ? "On acceptance (trip dates have passed)" : isCivilDate(date) ? <time dateTime={date}>{paymentDateText(date)}</time> : rule.kind === "on-acceptance" ? "On acceptance" : rule.kind === "after-acceptance" && rule.days ? `Accept + ${rule.days} ${rule.days === 1 ? "day" : "days"}` : null}</p>
  </div>;
}

type Payer = PaymentPlan["payers"][number];

function PaymentAmount({ pays, tcs }: { pays: number; tcs: number }) {
  return <div className="v4b-money-detail"><Money value={pays} />
    {tcs > 0 && <small>incl. <Money value={tcs} size="sm" tone="muted" /> TCS</small>}
  </div>;
}

/** V4 · E: each family's share of the option's price. A price breakdown only: the customer pays for the whole trip. */
function FamilyShares({ proposal, tierId }: { proposal: OperationalProposal; tierId: string }) {
  const prices = familyPrices(proposal, proposal.tiers?.length ? tierId : undefined);
  if (!prices || prices.families.length < 2) return null;
  const columns: DataTableColumn<(typeof prices.families)[number]>[] = [
    { id: "family", header: "Family", cell: ({ name }) => <strong>{name}</strong> },
    { id: "share", header: "Share of the trip price", align: "end", cell: ({ total }) => <Money value={total} /> },
  ];
  return <div className="v4b-stack">
    <h3 className="v4b-subtitle">Each family's share</h3>
    <DataTable className="v4b-payment-table" label="Each family's share" columns={columns} rows={prices.families}
      getRowId={({ familyId }) => familyId} mobileLayout="cards" density="compact" />
    <p className="v4b-muted">A price breakdown for the customer: the shares add up to <Money value={prices.total} size="sm" />. Payments are for the whole trip.</p>
  </div>;
}

function PaymentPreview({ plan, lead, invalidSchedule }: { plan: PaymentPlan; lead: string; invalidSchedule?: PaymentSchedule }) {
  const perFamily = plan.billing === "per-family";
  const hasTcs = plan.payers.some(({ tcs }) => tcs > 0);
  // V4 · E: one schedule per trip, never per family or per payer.
  const e = isVariantE() && !isVariantR();
  const title = e ? "Whole trip payments" : perFamily ? "What each family pays" : "What the lead traveller pays";
  const labels = invalidSchedule
    ? [...invalidSchedule.steps.map(({ label }, index) => label.trim() || `Step ${index + 1}`), invalidSchedule.balance.label.trim() || "Balance"]
    : [...new Set(plan.payers.flatMap((payer) => payer.steps.map(({ label }) => label)))];
  const columns: DataTableColumn<Payer>[] = [
    { id: "payer", header: perFamily ? "Family" : e ? "Trip" : "Payer", cell: ({ name }) => <strong>{perFamily ? name : e ? "Whole trip" : `${lead} (for everyone)`}</strong> },
    ...labels.map((label, index): DataTableColumn<Payer> => ({ id: `payment-${index}`, header: label, align: "end", cell: ({ steps }) => {
      const payments = steps.filter((step) => step.label === label);
      if (!payments.length) return "—";
      const total = payments.reduce((sum, step) => sum + step.pays, 0);
      const tcs = payments.reduce((sum, step) => sum + step.tcs, 0);
      return <PaymentAmount pays={total} tcs={tcs} />;
    } })),
    { id: "total", header: "Total", align: "end", cell: ({ pays, tcs }) => <PaymentAmount pays={pays} tcs={tcs} /> },
  ];
  return <div className="v4b-stack">
    <h3 className="v4b-subtitle">{title}</h3>
    {invalidSchedule && <p className="v4b-muted">Fix the schedule to see {perFamily ? "each family’s payments" : "the payments"}.</p>}
    {(invalidSchedule || plan.payers.length) ? <DataTable className="v4b-payment-table" label={title} columns={columns}
      rows={invalidSchedule ? [] : plan.payers} getRowId={({ familyId }) => familyId} mobileLayout="cards" density="compact" />
      : <p className="v4b-muted">Price the included services to preview the payments.</p>}
    {!invalidSchedule && plan.payers.length > 0 && <p className="v4b-muted">Amounts round to the rupee. The balance absorbs any difference.{hasTcs && " TCS is collected with each payment."}</p>}
  </div>;
}

export function PaymentScheduleEditor({ proposal, tier, plan, onSave, disabled, familyShares = true }: {
  proposal: OperationalProposal;
  tier: ProposalTier;
  plan: PaymentPlan;
  onSave: (tiers: ProposalTier[], event: string) => void;
  disabled: boolean;
  /** V4 · J shows each family's share in its own "Price for each family" section, so it turns this one off. */
  familyShares?: boolean;
}) {
  const tiers = tiersOf(proposal);
  const key = `parya.v4b.schedule.${proposal.id}.${tier.id}`;
  const [draft, setDraft, storageError] = useDraft<PaymentSchedule | null>(key, () => null);
  const schedule = draft ?? tier.schedule;
  const [confirm, setConfirm] = useState<"reset" | "copy">();
  const preview = draft ? calculatePaymentPlan(draft, plan.payers, plan.billing, proposal.start) : plan;
  const perFamily = preview.billing === "per-family";
  const percentBalance = schedule.steps.every(({ amount }) => amount.kind === "percent")
    ? Math.round((100 - schedule.steps.reduce((sum, { amount }) => sum + amount.value, 0)) * 100) / 100 : undefined;

  const change = (patch: Partial<PaymentSchedule>) => setDraft({ ...schedule, ...patch, source: "edited" });
  const changeStep = (id: string, patch: Partial<PaymentStep>) => change({ steps: schedule.steps.map((step) => step.id === id ? { ...step, ...patch } : step) });
  const move = (index: number, to: number) => {
    const steps = [...schedule.steps];
    steps.splice(to, 0, ...steps.splice(index, 1));
    change({ steps });
  };
  const save = (next: PaymentSchedule, all: boolean, event: string) => {
    onSave(tiers.map((option) => option.id === tier.id || all ? { ...option, schedule: next } : option), event);
    setDraft(null);
  };
  const reset = () => save(structuredClone(defaultSchedule), false, "Reset payment schedule to agency default");
  const copy = () => save(schedule, true, "Applied payment schedule to every option");
  const errors = preview.issues.filter((issue) => issue.severity === "error");
  const fieldError = (stepId: string, field: PaymentIssue["field"]) =>
    errors.find((issue) => issue.stepId === stepId && issue.field === field)?.message;
  const percentOverflow = errors.some(({ code }) => code === "percent-overflow");
  const fixedOverflow = errors.some(({ code }) => code === "fixed-overflow");
  const alertMessages = [...new Set(errors.length
    ? errors.filter(({ field }) => !field).map(({ message }) => message)
    : preview.issues.map(({ message }) => message))];
  if (errors.some(({ field }) => field)) alertMessages.push("Review the highlighted payment fields.");
  // V4 · J: a past-dated trip says so first, above the steps it explains, and the steps read "On acceptance".
  const passed = isVariantJ() && preview.issues.some(({ code }) => code === "trip-started");
  const alertOnTop = isVariantJ() && !errors.length && alertMessages.length > 0;
  const alert = alertMessages.length > 0 && <div className="v4b-schedule-alert" data-tone={errors.length ? "danger" : "warning"} role={errors.length ? "alert" : "status"}>
    <Icon name={errors.length ? "alert-circle" : "alert-triangle"} size="sm" />
    <div>{alertMessages.map((message) => <p key={message}>{message}</p>)}</div>
  </div>;

  return <Panel title={`Payment schedule${tiers.length > 1 ? ` · ${tier.name}` : ""}`} actions={<Button size="sm" variant="tertiary" disabled={disabled || schedule.source === "agency-default"}
    onClick={() => setConfirm("reset")}>Reset</Button>}>
    <div className="v4b-stack">
      {alertOnTop && alert}
      <p className="v4b-muted">{schedule.source === "agency-default" ? "From agency default" : "Edited schedule"}</p>
      {schedule.steps.map((step, index) => {
        const label = `Step ${index + 1}`;
        return <section className="v4b-card v4b-payment-step" key={step.id} aria-label={label}>
          <div className="v4b-bar v4b-card-heading v4b-payment-heading"><h3 className="v4b-subtitle">{index + 1} · {step.label || label}</h3>
            <Menu trigger={<IconButton label={`${label} actions`} icon="more-horizontal" variant="ghost" size="sm" disabled={disabled} />} items={[
              { id: "up", label: "Move up", icon: "arrow-up", disabled: index === 0, onSelect: () => move(index, index - 1) },
              { id: "down", label: "Move down", icon: "arrow-down", disabled: index === schedule.steps.length - 1, onSelect: () => move(index, index + 1) },
              { id: "delete", label: "Delete step", icon: "trash", destructive: true, onSelect: () => change({ steps: schedule.steps.filter(({ id }) => id !== step.id) }) },
            ]} />
          </div>
          <div className="v4b-payment-row">
            <TextField label="Label" aria-label={`Label · ${label}`} value={step.label} maxLength={32} disabled={disabled} error={fieldError(step.id, "label")} onValueChange={(label) => changeStep(step.id, { label })} />
            <div className="v4b-payment-amount">
              {step.amount.kind === "percent" ? <TextField label="Amount" aria-label={`Amount · ${label}`} type="number" min={1} max={100} step={0.01} value={step.amount.value || ""} disabled={disabled}
                error={fieldError(step.id, "amount") ?? (percentOverflow ? "Combined percentages must be 100% or less." : undefined)}
                onValueChange={(value) => changeStep(step.id, { amount: { kind: "percent", value: Number(value) } })} />
                : <MoneyField label="Amount" aria-label={`Amount · ${label}`} value={step.amount.value || null} hint={perFamily ? "From each family" : "For the trip"} disabled={disabled}
                  error={fieldError(step.id, "amount") ?? (fixedOverflow ? "Lower a payment amount to fit the total." : undefined)}
                  onValueChange={(value) => changeStep(step.id, { amount: { kind: "fixed", value: value ?? 0 } })} />}
              <div className="v4b-payment-unit"><SegmentedControl aria-label={`Amount type · ${label}`} size="sm" options={[
                { value: "percent", label: "%" }, { value: "fixed", label: "₹" },
              ]} value={step.amount.kind} disabled={disabled} onValueChange={(kind) => changeStep(step.id, { amount: { kind: kind as PaymentStep["amount"]["kind"], value: kind === "percent" ? 25 : 0 } })} /></div>
            </div>
            <DueField label={label} rule={step.due} start={proposal.start} passed={passed} disabled={disabled} error={fieldError(step.id, "due")} onChange={(due) => changeStep(step.id, { due })} />
          </div>
        </section>;
      })}
      <section className="v4b-card v4b-payment-step" aria-label="Balance">
        <div className="v4b-bar v4b-payment-heading"><h3 className="v4b-subtitle">Balance</h3></div>
        <div className="v4b-payment-row">
          <TextField label="Label" aria-label="Label · Balance" value={schedule.balance.label} maxLength={32} disabled={disabled} error={fieldError("balance", "label")} onValueChange={(label) => change({ balance: { ...schedule.balance, label } })} />
          <TextField className="v4b-balance-amount" label="Amount" aria-label="Amount · Balance" value={percentBalance !== undefined ? `${String(percentBalance).replace("-", "−")}% (remaining)` : "Remaining amount"}
            error={percentBalance !== undefined && percentBalance < 0 ? "The balance can’t be negative." : undefined} readOnly />
          <DueField label="Balance" rule={schedule.balance.due} start={proposal.start} passed={passed} disabled={disabled} error={fieldError("balance", "due")} onChange={(due) => change({ balance: { ...schedule.balance, due } })} />
        </div>
      </section>
      {!alertOnTop && alert}
      {storageError && <p role="alert" className="v4b-muted">{storageError}</p>}
      <div className="v4b-bar">
        <Button variant="secondary" leadingIcon="plus" disabled={disabled} onClick={() => change({ steps: [...schedule.steps,
          { id: uid(), label: `Payment ${schedule.steps.length + 1}`, amount: { kind: "percent", value: 0 }, due: { kind: "on-acceptance" } },
        ] })}>Add step</Button>
        {tiers.length > 1 && <Button variant="secondary" disabled={disabled} onClick={() => {
          if (tiers.some(({ id, schedule }) => id !== tier.id && schedule.source === "edited")) setConfirm("copy");
          else copy();
        }}>Use for every option</Button>}
        {draft && <Button variant="primary" disabled={disabled} onClick={() => save(schedule, false, "Saved payment schedule")}>Save schedule</Button>}
      </div>
      <PaymentPreview plan={preview} lead={proposal.client} invalidSchedule={errors.length ? schedule : undefined} />
      {isVariantE() && familyShares && <FamilyShares proposal={proposal} tierId={tier.id} />}
    </div>
    {confirm && <ConfirmDialog open tone="primary" title={confirm === "reset" ? "Reset the payment schedule?" : "Use this schedule for every option?"}
      description={confirm === "reset" ? "The agency default will replace these payment rules." : "This will replace the payment rules in the other options."}
      confirmLabel={confirm === "reset" ? "Reset schedule" : "Use for every option"} onConfirm={confirm === "reset" ? reset : copy}
      onOpenChange={(open) => { if (!open) setConfirm(undefined); }} />}
  </Panel>;
}
