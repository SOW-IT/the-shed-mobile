import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery } from "convex/react";
import { useRouter } from "expo-router";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { api } from "../../../convex/_generated/api";
import { Doc, Id } from "../../../convex/_generated/dataModel";
import {
  CAMPUS_FIELD_KEY,
  encodeYearMetadataValue,
  formatMetadataFieldValue,
  orderedSelectOptions,
  ROLE_FIELD_KEY,
  sameMetadata,
  STUDENT_YEAR_FIELD_KEY,
  yearOptionIdForStoredValue,
} from "../../../shared/attendanceMemberMeta";
import { MEMBER } from "../../../shared/flow";
import { markedRoleIn, type MarkedRole } from "../../../shared/memberRole";
import { isSowStaffAddress } from "../../../shared/rollcallImport";
import { capitalizeMemberName } from "../../../shared/rollcall";
import { typedMatches } from "../../../shared/typedConfirm";
import { DeleteImpact } from "@/components/attendance/DeleteImpact";
import { MemberRoleField } from "@/components/attendance/MemberRoleField";
import { MergeMemberSheet } from "@/components/attendance/MergeMemberSheet";
import { ChurchSelect } from "@/components/ChurchPicker";
import {
  Btn,
  DiscardDialog,
  dismissKeyboard,
  ErrorBanner,
  errorMessage,
  Field,
  isUnsaved,
  LoadingState,
  Select,
  Sheet,
  Toast,
  type ToastState,
  Txt,
  WarningBanner,
} from "@/components/ui";
import { alike, clashNote, editClashes, keepEdit, keepRecordEdits } from "@/components/ui/keepEdits";
import { memberUnsaved } from "@/components/unsavedForms";
import { sydneyDay } from "@/lib/sydneyTime";
import { durations, spacing, typography, useAppTheme } from "@/theme";

type MemberForm = {
  name: string;
  email: string;
  personalEmail: string;
  metadata: Record<string, string>;
  churchId: Id<"churches"> | null;
};

const EMPTY_MEMBER: MemberForm = { name: "", email: "", personalEmail: "", metadata: {}, churchId: null };

const memberForm = (row: Partial<MemberForm> | null | undefined): MemberForm => ({
  name: row?.name ?? "",
  email: row?.email ?? "",
  personalEmail: row?.personalEmail ?? "",
  metadata: row?.metadata ?? {},
  churchId: row?.churchId ?? null,
});

export function EditMemberSheet({
  visible,
  onClose,
  year,
  staffYear,
  memberId,
  metadataFields,
  eventAttendance,
  prefillName,
  onCreated,
}: {
  visible: boolean;
  onClose: () => void;
  year: number;
  staffYear: number;
  memberId: Id<"attendanceMembers"> | null;
  metadataFields: Doc<"attendanceMetadata">[];
  eventAttendance?: {
    attendanceId: Id<"attendance">;
    notes?: string;
  } | null;
  prefillName?: string;
  onCreated?: (memberId: Id<"attendanceMembers">) => void;
}) {
  const t = useAppTheme();
  const router = useRouter();
  const row = useQuery(
    api.attendanceMembers.get,
    visible && memberId ? { memberId, staffYear } : "skip"
  );
  const create = useMutation(api.attendanceMembers.create);
  const update = useMutation(api.attendanceMembers.update);
  const remove = useMutation(api.attendanceMembers.remove);
  const updateAttendance = useMutation(api.attendance.updateRecord);

  const isStaffOverlay = Boolean(row?.isStaffOverlay);
  const isStaffNow = Boolean(row?.isStaffNow);
  const nameLocked = isStaffOverlay && Boolean(row?.nameLocked);
  const me = useQuery(api.directory.me, visible ? {} : "skip");
  const canDelete = Boolean(me?.isAdmin);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [personalEmail, setPersonalEmail] = useState("");
  const [metadata, setMetadata] = useState<Record<string, string>>({});
  const [churchId, setChurchId] = useState<Id<"churches"> | null>(null);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [leavingToProfile, setLeavingToProfile] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteText, setDeleteText] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeFromDelete, setMergeFromDelete] = useState(false);
  const [mergeStaff, setMergeStaff] = useState<{ email: string; name: string } | null>(
    null
  );
  const [toast, setToast] = useState<ToastState>(null);
  const deleteImpact = useQuery(
    api.attendanceMembers.deletePreview,
    visible && deleteOpen && memberId ? { memberId } : "skip"
  );

  const duplicates = useQuery(
    api.attendanceMembers.byName,
    visible && !memberId && name.trim() ? { name: name.trim() } : "skip"
  );
  const hasDuplicate = !memberId && (duplicates?.length ?? 0) > 0;

  const typedEmail = (isStaffOverlay ? personalEmail : email).trim().toLowerCase();
  const savedEmail = (isStaffOverlay ? row?.personalEmail : row?.email) ?? "";
  const emailChanged =
    typedEmail.includes("@") && typedEmail !== savedEmail.toLowerCase();
  const staffForEmail = useQuery(
    api.attendanceMembers.staffForEmail,
    visible && emailChanged ? { email: typedEmail, staffYear } : "skip"
  );
  const staffEmailOwner = emailChanged ? (staffForEmail ?? null) : null;
  const sowAddress = !staffEmailOwner && isSowStaffAddress(typedEmail);

  const metadataSummary = (meta: Record<string, string>) =>
    metadataFields
      .map((f) => formatMetadataFieldValue(f.key, meta[f._id] ?? "", year, f.values))
      .filter(Boolean)
      .join(", ");

  // Each field by the name a warning gives it.
  const byLabel = (member: MemberForm, memberNotes: string): Record<string, unknown> => ({
    name: member.name,
    email: isStaffOverlay ? member.personalEmail : member.email,
    church: member.churchId,
    notes: memberNotes,
    ...Object.fromEntries(metadataFields.map((f) => [f.key, member.metadata[f._id]])),
  });
  const typedByLabel = byLabel({ name, email, personalEmail, metadata, churchId }, notes);
  const [clashed, setClashed] = useState<string[]>([]);
  const savedByLabel = byLabel(memberForm(row), eventAttendance?.notes ?? "");
  const clashing = clashed.filter((label) => !alike(typedByLabel[label], savedByLabel[label]));
  // Once a field matches the saved one again, a later edit to it replaces nothing of theirs.
  if (clashing.length < clashed.length) setClashed(clashing);
  const noteClashes = useEffectEvent((from: { member: MemberForm; notes: string }) => {
    if (submitting) return; // Our own save coming back.
    const loaded = byLabel(from.member, from.notes);
    const found = Object.keys(typedByLabel).filter((label) =>
      editClashes(typedByLabel[label], loaded[label], savedByLabel[label])
    );
    if (found.length > 0) setClashed((labels) => [...new Set([...labels, ...found])]);
  });

  // The saved values the form was filled from, for the member it was filled for.
  const filled = useRef<{ who: string; member: MemberForm; notes: string } | null>(null);
  useEffect(() => {
    if (!visible) {
      filled.current = null;
      return;
    }
    // Still loading, or someone else deleted them while the form was open.
    const who = memberId ?? "new";
    if (memberId && (row === undefined || (row === null && filled.current?.who === who))) return;
    const latest = memberId ? memberForm(row) : { ...EMPTY_MEMBER, name: capitalizeMemberName(prefillName ?? "") };
    const latestNotes = eventAttendance?.notes ?? "";
    const from = filled.current;
    filled.current = { who, member: latest, notes: latestNotes };
    if (from?.who === who) {
      const { member, notes: loadedNotes } = from;
      if (memberId) noteClashes(from);
      // The saved member arrived again: keep what was typed.
      setName((typed) => keepEdit(typed, member.name, latest.name));
      setEmail((typed) => keepEdit(typed, member.email, latest.email));
      setPersonalEmail((typed) => keepEdit(typed, member.personalEmail, latest.personalEmail));
      setMetadata((typed) => keepRecordEdits(typed, member.metadata, latest.metadata));
      setChurchId((typed) => keepEdit(typed, member.churchId, latest.churchId));
      setNotes((typed) => keepEdit(typed, loadedNotes, latestNotes));
      return;
    }
    setName(latest.name);
    setEmail(latest.email);
    setPersonalEmail(latest.personalEmail);
    setMetadata(latest.metadata);
    setChurchId(latest.churchId);
    setNotes(latestNotes);
    setClashed([]);
    setError(null);
    setDeleteOpen(false);
    setDeleteText("");
    setConfirmOpen(false);
    setMergeOpen(false);
  }, [visible, memberId, row, eventAttendance?.notes, prefillName]);

  const sameText = (typed: string, saved: string | undefined) =>
    typed.trim().toLowerCase() === (saved ?? "").trim().toLowerCase();
  const notesChanged =
    Boolean(eventAttendance) && notes.trim() !== (eventAttendance?.notes ?? "").trim();
  const memberChanged =
    !row ||
    name.trim() !== row.name.trim() ||
    !sameText(isStaffOverlay ? personalEmail : email, isStaffOverlay ? row.personalEmail : row.email) ||
    !sameMetadata(metadata, row.metadata) ||
    (!isStaffOverlay && churchId !== (row.churchId ?? null));
  const dirty = !memberId || memberChanged || notesChanged;

  const saved = memberForm(row);
  const newMember = { ...EMPTY_MEMBER, name: capitalizeMemberName(prefillName ?? "") };
  const unsaved = memberId
    ? Boolean(row) &&
      memberUnsaved(
        {
          name,
          email: isStaffOverlay ? personalEmail : email,
          metadata,
          churchId: isStaffOverlay ? null : churchId,
          notes: eventAttendance ? notes : "",
        },
        {
          name: saved.name,
          email: isStaffOverlay ? saved.personalEmail : saved.email,
          metadata: saved.metadata,
          churchId: isStaffOverlay ? null : saved.churchId,
          notes: eventAttendance?.notes ?? "",
        }
      )
    : isUnsaved({ name, email, personalEmail, metadata, churchId }, newMember);

  const markRole = (roleFieldId: string, mark: MarkedRole | null) =>
    setMetadata((prev) => {
      const next = { ...prev };
      const savedRaw = row?.metadata?.[roleFieldId];
      const savedMark = markedRoleIn(metadataFields, row?.metadata);
      if (savedRaw && mark === savedMark) next[roleFieldId] = savedRaw;
      else if (mark) next[roleFieldId] = mark;
      else delete next[roleFieldId];
      return next;
    });

  const handleSave = () => {
    if (hasDuplicate) {
      setConfirmOpen(true);
      return;
    }
    void submit();
  };

  const submit = async () => {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      let createdId: Id<"attendanceMembers"> | null = null;
      if (memberId && memberChanged) {
        await update({
          memberId,
          name,
          email: email || undefined,
          personalEmail: isStaffOverlay ? personalEmail : undefined,
          metadata,
          staffYear,
          ...(isStaffOverlay ? {} : { churchId }),
        });
      } else if (!memberId) {
        createdId = await create({ name, email: email || undefined, metadata, churchId: churchId ?? undefined });
      }
      if (eventAttendance && notesChanged) {
        await updateAttendance({
          attendanceId: eventAttendance.attendanceId,
          notes,
        });
      }
      onClose();
      if (createdId) onCreated?.(createdId);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSubmitting(false);
    }
  };

  const onDelete = async () => {
    if (!memberId || isStaffOverlay) return;
    setSubmitting(true);
    setError(null);
    try {
      const deleted = await remove({ memberId });
      await dismissKeyboard();
      setToast({
        text: deleted
          ? `Deleted ${name.trim()}`
          : `${name.trim()} had already been removed`,
      });
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSubmitting(false);
    }
  };

  // An error stays where it happened: opening or closing the delete sheet clears it.
  const showDelete = (open: boolean) => {
    setError(null);
    setDeleteOpen(open);
  };

  const loading = Boolean(memberId && row === undefined);
  const gone = Boolean(memberId) && row === null;

  const openProfile = () => {
    if (!memberId) return;
    onClose();
    router.push({ pathname: "/member/[id]", params: { id: memberId } });
  };

  const sheet = (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={memberId ? "Edit member" : "New member"}
      unsaved={!submitting && unsaved}
      headerRight={
        memberId && !loading && !gone ? (
          <View style={styles.headerActions}>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel="Member profile"
              hitSlop={8}
              onPress={() => (unsaved ? setLeavingToProfile(true) : openProfile())}
              style={({ pressed }) => [
                styles.headerButton,
                { backgroundColor: t.ghost },
                pressed && { opacity: 0.7 },
              ]}
            >
              <Ionicons name="person-outline" size={18} color={t.ghostText} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Merge duplicate"
              hitSlop={8}
              onPress={() => {
                setMergeFromDelete(false);
                setMergeStaff(null);
                setMergeOpen(true);
              }}
              style={({ pressed }) => [
                styles.headerButton,
                { backgroundColor: t.ghost },
                pressed && { opacity: 0.7 },
              ]}
            >
              <Ionicons name="git-merge-outline" size={18} color={t.ghostText} />
            </Pressable>
            {!isStaffOverlay && !isStaffNow && canDelete ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Delete member"
                hitSlop={8}
                onPress={() => showDelete(true)}
                style={({ pressed }) => [
                  styles.headerButton,
                  { backgroundColor: t.dangerSoft },
                  pressed && { opacity: 0.7 },
                ]}
              >
                <Ionicons name="trash-outline" size={18} color={t.danger} />
              </Pressable>
            ) : null}
          </View>
        ) : null
      }
      footer={
        loading ? null : gone ? (
          <Btn title="Close" variant="ghost" onPress={onClose} />
        ) : (
          <View style={{ gap: spacing.sm }}>
            <WarningBanner message={clashNote(clashing)} />
            <Btn
              title="Save"
              onPress={handleSave}
              loading={submitting}
              disabled={!dirty || !name.trim() || Boolean(staffEmailOwner) || sowAddress}
            />
          </View>
        )
      }
    >
      {loading ? (
        <LoadingState />
      ) : gone ? (
        <WarningBanner
          message={`${name.trim() || "This member"} was just deleted or merged by someone else.`}
        />
      ) : (
        <>
          <Field
            label="Name"
            value={name}
            onChangeText={(text) => setName(capitalizeMemberName(text))}
            placeholder="Full name"
            autoCapitalize="words"
            disabled={nameLocked}
          />
          {hasDuplicate ? (
            <Txt
              style={[typography.caption, { color: t.warning, marginTop: 4 }]}
            >
              A member with this name already exists.
            </Txt>
          ) : null}
          {isStaffOverlay ? (
            <Field
              label="Staff email"
              testID="member-staff-email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              disabled
            />
          ) : null}
          <Field
            label={isStaffOverlay ? "Personal email (optional)" : "Email (optional)"}
            testID="member-email"
            value={isStaffOverlay ? personalEmail : email}
            onChangeText={isStaffOverlay ? setPersonalEmail : setEmail}
            placeholder={isStaffOverlay ? "Their personal email" : undefined}
            keyboardType="email-address"
          />
          {sowAddress ? (
            <WarningBanner message="That's an SOW staff address. Add their personal email instead." />
          ) : null}
          {staffEmailOwner && isStaffOverlay ? (
            <WarningBanner
              message={`This is ${staffEmailOwner.name}'s staff email. Add a personal email here instead.`}
            />
          ) : staffEmailOwner && !memberId ? (
            <WarningBanner
              message={`This is ${staffEmailOwner.name}'s staff email. They're already in the list as staff.`}
            />
          ) : staffEmailOwner ? (
            <View style={{ gap: spacing.sm }}>
              <WarningBanner
                message={`This is ${staffEmailOwner.name}'s staff email. Merge into them instead.`}
              />
              <Btn
                title={`Merge into ${staffEmailOwner.name}`}
                icon="git-merge-outline"
                variant="tonal"
                onPress={() => {
                  setMergeFromDelete(false);
                  setMergeStaff(staffEmailOwner);
                  setMergeOpen(true);
                }}
              />
            </View>
          ) : null}
          {isStaffOverlay ? (
            <Field
              label="Local church"
              value={row?.profileChurch ?? "Not set"}
              onChangeText={() => {}}
              disabled
            />
          ) : (
            <ChurchSelect
              churchId={churchId}
              onChange={setChurchId}
              visibility={isStaffNow ? "staff-record" : "member"}
            />
          )}
          {metadataFields.map((field) => {
            const lockedForStaff =
              (isStaffOverlay || isStaffNow) &&
              (field.key === CAMPUS_FIELD_KEY || field.key === ROLE_FIELD_KEY);
            if (field.key === ROLE_FIELD_KEY) {
              const pending = markedRoleIn(metadataFields, metadata);
              const shown =
                lockedForStaff && row
                  ? row.role
                  : pending
                    ? { role: pending, source: "marked" as const }
                    : (row?.role.automatic ?? { role: MEMBER, source: "none" as const });
              return (
                <MemberRoleField
                  key={field._id}
                  role={shown.role}
                  source={shown.source}
                  marked={pending}
                  onMark={lockedForStaff ? undefined : (mark) => markRole(field._id, mark)}
                  ruleSettings={row?.roleRuleSettings}
                />
              );
            }
            return field.type === "select" ? (
              <Select
                key={field._id}
                label={
                  field.key === STUDENT_YEAR_FIELD_KEY
                    ? `${field.key} (in ${year})`
                    : field.key
                }
                value={
                  field.key === STUDENT_YEAR_FIELD_KEY && field.values
                    ? yearOptionIdForStoredValue(
                        metadata[field._id] ?? "",
                        year,
                        field.values
                      )
                    : (metadata[field._id] ?? "")
                }
                options={[
                  { label: "—", value: "" },
                  ...orderedSelectOptions(field.values, field.lockedValues).map(
                    ({ id, label }) => ({ label, value: id })
                  ),
                ]}
                disabled={lockedForStaff}
                onSelect={(v) =>
                  setMetadata((prev) => {
                    const next = { ...prev };
                    if (!v) {
                      delete next[field._id];
                      return next;
                    }
                    if (field.key === STUDENT_YEAR_FIELD_KEY && field.values) {
                      const encoded = encodeYearMetadataValue(
                        v,
                        year,
                        field.values
                      );
                      if (encoded) next[field._id] = encoded;
                      else delete next[field._id];
                    } else {
                      next[field._id] = v;
                    }
                    return next;
                  })
                }
              />
            ) : (
              <Field
                key={field._id}
                label={field.key}
                value={metadata[field._id] ?? ""}
                onChangeText={(v) =>
                  setMetadata((prev) => ({ ...prev, [field._id]: v }))
                }
                disabled={lockedForStaff}
              />
            );
          })}
          {eventAttendance ? (
            <View style={{ gap: 4 }}>
              <Field
                label="Notes for this event"
                value={notes}
                onChangeText={setNotes}
                placeholder="Only for this sign-in…"
                multiline
              />
              <Txt style={[typography.caption, { color: t.muted }]}>
                Saved with this sign-in, like its time, not on the member.
              </Txt>
            </View>
          ) : null}
          <ErrorBanner message={deleteOpen ? null : error} />
          <Sheet
            visible={deleteOpen}
            onClose={() => showDelete(false)}
            title="Delete member"
            footer={
              <View style={{ gap: spacing.sm }}>
                <Btn
                  title={
                    deleteImpact && deleteImpact.total > 0
                      ? `Delete member and ${deleteImpact.total} record${
                          deleteImpact.total === 1 ? "" : "s"
                        }`
                      : "Delete permanently"
                  }
                  variant="danger"
                  loading={submitting}
                  disabled={
                    deleteImpact === undefined ||
                    !typedMatches(deleteText, name)
                  }
                  onPress={() => void onDelete()}
                />
                <Btn
                  title="Merge instead"
                  icon="git-merge-outline"
                  variant="tonal"
                  onPress={() => {
                    showDelete(false);
                    setMergeFromDelete(true);
                    setMergeStaff(null);
                    setTimeout(() => setMergeOpen(true), durations.sheetHandoff);
                  }}
                />
              </View>
            }
          >
            {deleteImpact === undefined ? (
              <LoadingState />
            ) : (
              <>
                <DeleteImpact
                  title={
                    deleteImpact && deleteImpact.total > 0
                      ? `Removes ${name.trim()} from ${
                          deleteImpact.total === 1 ? "1 event" : `${deleteImpact.total} events`
                        }`
                      : `${name.trim()} has no attendance`
                  }
                  body="Their attendance is deleted from rolls, exports and Insights."
                  rows={(deleteImpact?.events ?? []).map((e) => ({
                    key: e.attendanceId,
                    name: e.name,
                    detail: sydneyDay(e.dateStart),
                  }))}
                  total={deleteImpact?.total ?? 0}
                />
                <Txt style={[typography.body, { color: t.text, marginTop: spacing.sm }]}>
                  {eventAttendance ? "Just this event? Remove their sign-in instead. " : ""}
                  Duplicate? Merge instead to keep their attendance.
                </Txt>
                <Txt style={[typography.body, { color: t.text, marginTop: spacing.sm }]}>
                  Type <Txt style={{ fontWeight: "800" }}>{name.trim()}</Txt> to
                  delete.
                </Txt>
                <Field
                  label="Member name"
                  testID="delete-confirm-name"
                  value={deleteText}
                  onChangeText={setDeleteText}
                  placeholder={name}
                />
                <ErrorBanner message={error} />
              </>
            )}
          </Sheet>
          {memberId ? (
            <MergeMemberSheet
              visible={mergeOpen}
              onClose={() => setMergeOpen(false)}
              onMerged={(summary) => {
                setToast({ text: summary });
                onClose();
              }}
              memberId={memberId}
              memberEmail={row?.email}
              isStaff={isStaffOverlay}
              year={year}
              staffYear={staffYear}
              removeViewedByDefault={mergeFromDelete}
              initialStaff={mergeStaff}
            />
          ) : null}
          <Sheet
            visible={confirmOpen}
            onClose={() => setConfirmOpen(false)}
            title="Name already exists"
            footer={
              <Btn
                title="Create anyway"
                variant="danger"
                loading={submitting}
                onPress={() => {
                  setConfirmOpen(false);
                  void submit();
                }}
              />
            }
          >
            <Txt style={[typography.body, { color: t.text }]}>
              {(duplicates?.length ?? 0) === 1
                ? `A member named "${name.trim()}" already exists:`
                : `${duplicates?.length} members named "${name.trim()}" already exist:`}
            </Txt>
            {(duplicates ?? []).map((dup) => {
              const summary = metadataSummary(dup.metadata);
              return (
                <View
                  key={dup._id}
                  style={{
                    gap: 2,
                    marginTop: spacing.sm,
                    paddingLeft: spacing.sm,
                    borderLeftWidth: 2,
                    borderLeftColor: t.warning,
                  }}
                >
                  <Txt style={[typography.headline, { color: t.text }]}>
                    {dup.name}
                  </Txt>
                  {dup.email ? (
                    <Txt style={[typography.caption, { color: t.muted }]}>
                      {dup.email}
                    </Txt>
                  ) : null}
                  {summary ? (
                    <Txt style={[typography.caption, { color: t.muted }]}>
                      {summary}
                    </Txt>
                  ) : null}
                </View>
              );
            })}
            <Txt
              style={[typography.body, { color: t.text, marginTop: spacing.md }]}
            >
              Are you sure you want to create another member with the same name?
            </Txt>
          </Sheet>
        </>
      )}
      <DiscardDialog
        visible={leavingToProfile && visible}
        onDiscard={() => {
          setLeavingToProfile(false);
          openProfile();
        }}
        onKeep={() => setLeavingToProfile(false)}
      />
    </Sheet>
  );

  return (
    <>
      {sheet}
      <Toast toast={toast} />
    </>
  );
}

const styles = StyleSheet.create({
  headerActions: { flexDirection: "row", gap: spacing.sm },
  headerButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
});
