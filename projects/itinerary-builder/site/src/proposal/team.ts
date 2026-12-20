// Sample agency team for the V4 assignee controls. The signed-in shell user is Vimal Joseph.
export interface TeamMember {
  name: string;
  role: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  languages?: string[];
  hours?: string;
}

export const team: TeamMember[] = [
  { name: "Vimal Joseph", role: "Owner" },
  { name: "Anjali Nair", role: "Travel consultant", phone: "+91 98200 14210", whatsapp: "+919820014210",
    email: "anjali@flyhumaresaath.in", languages: ["English", "Hindi"], hours: "9am–8pm IST" },
  { name: "Rahul Menon", role: "Travel consultant" },
  { name: "Fathima Kareem", role: "Operations" },
  { name: "Arjun Das", role: "Sales" },
];

export const currentUser = team[0];

interface ProposalAssignment {
  owner: string;
  coAssignees?: string[];
}

const uniqueNames = (names: readonly string[]) => [...new Set(names.map((name) => name.trim()).filter(Boolean))];

export function proposalAssignees({ owner, coAssignees }: ProposalAssignment) {
  return uniqueNames([owner, ...(coAssignees ?? [])]);
}

export function proposalAssignment(currentOwner: string, selected: readonly string[]): ProposalAssignment {
  const names = uniqueNames(selected);
  const owner = names.includes(currentOwner) ? currentOwner : names[0] ?? "";
  const coAssignees = names.filter((name) => name !== owner);
  return { owner, coAssignees: coAssignees.length ? coAssignees : undefined };
}

/** Retain former team members on existing proposals until an admin removes them. */
export function proposalTeam(selected: readonly string[], roster = team.map(({ name }) => name)) {
  return uniqueNames([...roster, ...selected]).map((name): TeamMember => assignee(name) ?? { name, role: "" });
}

/** The stored owner when it is a known team member, otherwise null (unassigned). */
export function assignee(owner: string | undefined): TeamMember | null {
  return team.find((member) => member.name === owner) || null;
}
