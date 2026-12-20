import { FormGrid, FormSection, TextField } from "@paryatech/ui";
import type { Traveller } from "../l-types";

export function NTravellerNames({ travellers, onName }: {
  travellers: Traveller[];
  onName: (id: string, name: string) => void;
}) {
  const counts = { Adult: 0, Child: 0, Infant: 0 };
  return <FormSection title="Traveller names" description="Add names as they become available." icon="id-card">
    <FormGrid columns={2}>
      {travellers.map(({ id, name, category }) => <TextField key={id} label={`${category} ${++counts[category]} name`}
        value={name} maxLength={160} autoComplete="off" onValueChange={(value) => onName(id, value)} />)}
    </FormGrid>
  </FormSection>;
}
