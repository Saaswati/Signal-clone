/** Small helpers for describing people and the groups you share with them,
 * used by the conversation hero and the contact "About" card. */
import type { ReactNode } from "react";
import type { Conversation } from "./types";

/** Groups (that I'm in) which also include this user, most recent first. */
export function commonGroups(conversations: Record<number, Conversation>, userId: number): Conversation[] {
  return Object.values(conversations)
    .filter((c) => c.type === "group" && c.members.some((m) => m.user.id === userId))
    .sort((a, b) => b.last_activity_at.localeCompare(a.last_activity_at));
}

/** Signal's wording: "No groups in common", "Member of **A**",
 * "Member of **A** and **B**", "Member of **A**, **B** and N more". */
export function commonGroupsLine(groups: Conversation[]): ReactNode {
  if (!groups.length) return "No groups in common";
  const b = (c: Conversation) => <b key={c.id}>{c.title}</b>;
  if (groups.length === 1) return <>Member of {b(groups[0])}</>;
  if (groups.length === 2) return <>Member of {b(groups[0])} and {b(groups[1])}</>;
  if (groups.length === 3)
    return (
      <>
        Member of {b(groups[0])}, {b(groups[1])} and {b(groups[2])}
      </>
    );
  return (
    <>
      Member of {b(groups[0])}, {b(groups[1])} and {groups.length - 2} more groups
    </>
  );
}

/** "Sanju Vemula, Ayesha, and you" — or "A, B, C and N others" for big groups. */
export function groupMembersLine(otherNames: string[]): string {
  if (!otherNames.length) return "Only you";
  if (otherNames.length <= 3) return `${otherNames.join(", ")}, and you`;
  return `${otherNames.slice(0, 3).join(", ")} and ${otherNames.length - 3 + 1} others`;
}
