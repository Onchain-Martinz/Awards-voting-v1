"use client";

import { useActionState } from "react";
import { updateEventAction } from "@/server/event/actions";
import { initialActionState } from "@/lib/action-state";
import {
  Field,
  Input,
  Textarea,
  Select,
  Alert,
  Card,
} from "@/components/ui/primitives";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { ImageUpload } from "./ImageUpload";

export interface EventFormValues {
  title: string;
  subtitle: string;
  description: string;
  bannerImageUrl: string;
  votePrice: number;
  status: "DRAFT" | "LIVE" | "CLOSED";
  showLeaderboardDuringVoting: boolean;
  showResultsAfterClose: boolean;
  startAt: string; // datetime-local value or ""
  endAt: string;
}

export function EventSettingsForm({
  eventId,
  event,
}: {
  eventId: string;
  event: EventFormValues;
}) {
  const [state, action] = useActionState(updateEventAction, initialActionState);
  const err = state.fieldErrors;

  return (
    <form action={action} className="space-y-6">
      {/* The specific event being edited (PASS 2 selected-event context). */}
      <input type="hidden" name="id" value={eventId} />
      {state.message && (
        <Alert variant={state.ok ? "success" : "error"}>{state.message}</Alert>
      )}

      <Card className="space-y-4">
        <h2 className="text-sm font-semibold text-slate-900">Event details</h2>

        <Field label="Event title" htmlFor="title" required error={err?.title}>
          <Input id="title" name="title" defaultValue={event.title} required />
        </Field>

        <Field label="Subtitle / tagline" htmlFor="subtitle" error={err?.subtitle}>
          <Input id="subtitle" name="subtitle" defaultValue={event.subtitle} />
        </Field>

        <Field label="Description" htmlFor="description" error={err?.description}>
          <Textarea
            id="description"
            name="description"
            defaultValue={event.description}
          />
        </Field>

        <ImageUpload
          name="bannerImageUrl"
          label="Banner / hero image"
          defaultValue={event.bannerImageUrl}
          aspect="banner"
          hint="Optional. Shown across the top of the public homepage."
        />
      </Card>

      <Card className="space-y-4">
        <h2 className="text-sm font-semibold text-slate-900">Voting</h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Vote price (₦ per vote)"
            htmlFor="votePrice"
            required
            error={err?.votePrice}
          >
            <Input
              id="votePrice"
              name="votePrice"
              type="number"
              min={1}
              step={1}
              defaultValue={event.votePrice}
              required
            />
          </Field>

          <Field label="Voting status" htmlFor="status" error={err?.status}>
            <Select id="status" name="status" defaultValue={event.status}>
              <option value="DRAFT">Draft (hidden, no voting)</option>
              <option value="LIVE">Live (voting open)</option>
              <option value="CLOSED">Closed (no new votes)</option>
            </Select>
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Start date (optional)" htmlFor="startAt" error={err?.startAt}>
            <Input
              id="startAt"
              name="startAt"
              type="datetime-local"
              defaultValue={event.startAt}
            />
          </Field>
          <Field label="End date (optional)" htmlFor="endAt" error={err?.endAt}>
            <Input
              id="endAt"
              name="endAt"
              type="datetime-local"
              defaultValue={event.endAt}
            />
          </Field>
        </div>

        <label className="flex items-center gap-3 text-sm text-slate-700">
          <input
            type="checkbox"
            name="showLeaderboardDuringVoting"
            defaultChecked={event.showLeaderboardDuringVoting}
            className="h-4 w-4 rounded border-slate-300"
          />
          Show leaderboard publicly while voting is live
        </label>

        <label className="flex items-center gap-3 text-sm text-slate-700">
          <input
            type="checkbox"
            name="showResultsAfterClose"
            defaultChecked={event.showResultsAfterClose}
            className="h-4 w-4 rounded border-slate-300"
          />
          Show final results publicly after voting closes
        </label>
      </Card>

      <div className="flex justify-end">
        <SubmitButton pendingText="Saving…">Save settings</SubmitButton>
      </div>
    </form>
  );
}
