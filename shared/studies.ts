import type { Infer } from "convex/values";
import type { studyBlockValidator, studyPartValidator } from "../convex/studyData";
import { isMemberOfDepartment, type ProfileLike } from "./flow";

export type StudyBlock = Infer<typeof studyBlockValidator>;
export type StudyBlockType = StudyBlock["type"];
export type StudyPart = Infer<typeof studyPartValidator>;

export const STUDY_STATUS_LABELS: Record<"draft" | "published" | "retired", string> = {
  draft: "Draft",
  published: "Published",
  retired: "Retired",
};

export const STUDY_BLOCK_LABELS: Record<StudyBlockType, string> = {
  heading: "Heading",
  text: "Text",
  passage: "Bible passage",
  question: "Question",
};

export const STUDY_LIMITS = {
  title: 100,
  summary: 400,
  parts: 30,
  blocks: 60,
  heading: 150,
  text: 8000,
  passage: 200,
  question: 1000,
  files: 5,
  unsavedFiles: 50,
  studies: 500,
  fileName: 120,
  fileBytes: 20 * 1024 * 1024,
  tags: 60,
  tagName: 40,
  tagsOnOne: 8,
  bytes: 800_000,
} as const;

export class StudyError extends Error {}

export const canEditStudies = (profile: ProfileLike, isAdmin: boolean, studyTeam: string): boolean =>
  isAdmin || isMemberOfDepartment(profile, studyTeam);

export const emptyStudyBlock = (type: StudyBlockType, id: string): StudyBlock =>
  type === "passage" ? { type, id, reference: "" } : { type, id, text: "" };

export const emptyStudyPart = (id: string): StudyPart => ({ id, title: "", blocks: [], files: [] });

const wordsOf = (block: StudyBlock): string => (block.type === "passage" ? block.reference : block.text).trim();

const within = (value: string, most: number, what: string): string => {
  const trimmed = value.trim();
  if (trimmed.length > most) throw new StudyError(`${what} can be at most ${most} characters.`);
  return trimmed;
};

export const cleanStudyTitle = (raw: string): string => {
  const title = within(raw, STUDY_LIMITS.title, "A title");
  if (!title) throw new StudyError("Give the study a title.");
  return title;
};

export const cleanStudySummary = (raw: string): string => within(raw, STUDY_LIMITS.summary, "A summary");

export const cleanStudyTag = (raw: string): string => {
  const name = within(raw.replace(/\s+/g, " "), STUDY_LIMITS.tagName, "A tag");
  if (!name) throw new StudyError("Type a name for the tag.");
  return name;
};

const cleanBlock = (block: StudyBlock): StudyBlock => {
  const words = within(wordsOf(block), STUDY_LIMITS[block.type], `A ${STUDY_BLOCK_LABELS[block.type].toLowerCase()}`);
  return block.type === "passage" ? { ...block, reference: words } : { ...block, text: words };
};

const assertOwnIds = (ids: readonly string[]) => {
  if (ids.some((id) => !id) || new Set(ids).size !== ids.length) {
    throw new StudyError("Something went wrong with this study's layout. Close the editor and open it again.");
  }
};

export const cleanStudyParts = (parts: readonly StudyPart[]): StudyPart[] => {
  if (parts.length > STUDY_LIMITS.parts) throw new StudyError(`A study can have at most ${STUDY_LIMITS.parts} parts.`);
  const cleaned = parts.map((part) => {
    if (part.blocks.length > STUDY_LIMITS.blocks) {
      throw new StudyError(`A part can have at most ${STUDY_LIMITS.blocks} sections.`);
    }
    if (part.files.length > STUDY_LIMITS.files) {
      throw new StudyError(`A part can have at most ${STUDY_LIMITS.files} PDFs.`);
    }
    return {
      id: part.id,
      title: within(part.title, STUDY_LIMITS.title, "A part's title"),
      blocks: part.blocks.map(cleanBlock).filter((block) => wordsOf(block) !== ""),
      files: part.files.map((file) => ({
        storageId: file.storageId,
        name: within(file.name, STUDY_LIMITS.fileName, "A file name") || "Handout.pdf",
      })),
    };
  });
  assertOwnIds(cleaned.map((part) => part.id));
  assertOwnIds(cleaned.flatMap((part) => part.blocks.map((block) => block.id)));
  if (new TextEncoder().encode(JSON.stringify(cleaned)).length > STUDY_LIMITS.bytes) {
    throw new StudyError("This study is too long to save. Split it into two studies, or attach some of it as a PDF.");
  }
  return cleaned;
};

export const partName = (part: Pick<StudyPart, "title">, index: number): string =>
  part.title ? `Part ${index + 1}: ${part.title}` : `Part ${index + 1}`;

export const isEmptyPart = (part: StudyPart): boolean => part.blocks.length === 0 && part.files.length === 0;

export const whyNotPublish = (parts: readonly StudyPart[]): string | null => {
  if (parts.length === 0) return "Add a part before you publish this study.";
  const empty = parts.findIndex(isEmptyPart);
  return empty === -1 ? null : `Part ${empty + 1} has nothing in it. Add to it or remove it before you publish.`;
};

export const whyNotSave = (parts: readonly StudyPart[]): string | null => {
  if (parts.length === 0) return "Groups may be using this study, so it needs at least one part.";
  const empty = parts.findIndex(isEmptyPart);
  return empty === -1 ? null : `Part ${empty + 1} has nothing in it. Groups may be using this study, so add to it or remove it.`;
};

export const studyShape = (parts: readonly StudyPart[]) => ({
  partCount: parts.length,
  questionCount: parts.reduce((sum, part) => sum + part.blocks.filter((block) => block.type === "question").length, 0),
});

const counted = (count: number, one: string): string => `${count} ${one}${count === 1 ? "" : "s"}`;

export const studyShapeLine = ({ partCount, questionCount }: ReturnType<typeof studyShape>): string =>
  [counted(partCount, "part"), ...(questionCount > 0 ? [counted(questionCount, "question")] : [])].join(", ");

type Listed = { title: string; summary: string; tags: readonly { name: string }[]; tagIds: readonly string[] };

export const studyMatches = (study: Listed, search: string, tagId: string | null): boolean => {
  if (tagId !== null && !study.tagIds.includes(tagId)) return false;
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const text = [study.title, study.summary, ...study.tags.map((tag) => tag.name)].join(" ").toLowerCase();
  return words.every((word) => text.includes(word));
};

export const bibleGatewayUrl = (reference: string): string =>
  `https://www.biblegateway.com/passage/?search=${encodeURIComponent(reference)}&version=ESV`;
