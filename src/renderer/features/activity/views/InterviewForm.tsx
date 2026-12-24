import type { JSX } from 'react';
import { interviewFields, interviewInput, interviewStatuses, type InterviewInput } from '../../../../shared/contracts/activity';
import { interviewStages } from '../../../../shared/contracts/application';
import { TextField } from '../../../components/ui/TextField';
import { SelectField } from '../../../components/ui/SelectField';
import { DateTimeField } from '../../../components/ui/DateTimeField';

interface InterviewFormProps {
  values: InterviewInput;
  errors: Record<string, string>;
  error: string;
  isBusy: boolean;
  onChange: (values: InterviewInput) => void;
  onSave: () => void;
  onCancel: () => void;
}

export function InterviewForm({
  values, errors, error, isBusy, onChange, onSave, onCancel,
}: InterviewFormProps): JSX.Element {
  return (
    <form noValidate onSubmit={(event) => { event.preventDefault(); onSave(); }}>
      <div className="form-heading"><h3>Interview</h3></div>
      {error && <p className="alert" role="alert">{error}</p>}
      <fieldset className="form-fields" disabled={isBusy}>
        <legend className="sr-only">Interview details</legend>
        <div className="fields">
          <TextField
            name="interview-title"
            label="Title"
            value={values.title}
            maxLength={200}
            required
            error={errors.title}
            onChange={(title) => onChange({ ...values, title })}
          />
          <SelectField
            name="interview-state"
            label="Status"
            value={values.status}
            options={interviewStatuses}
            optional={false}
            error={errors.status}
            onChange={(value) => onChange({ ...values, status: interviewInput.shape.status.parse(value) })}
          />
          <SelectField
            name="interview-round"
            label="Interview round (optional)"
            value={values.round}
            options={interviewStages}
            error={errors.round}
            onChange={(value) => onChange({ ...values, round: interviewFields.shape.round.parse(value) })}
          />
          <DateTimeField
            name="interview-date"
            label="Date"
            type="date"
            value={values.localDate}
            required
            error={errors.localDate}
            onChange={(localDate) => onChange({ ...values, localDate })}
          />
          <DateTimeField
            name="interview-time"
            label="Time (24 hour)"
            type="time"
            value={values.localTime}
            required
            error={errors.localTime}
            onChange={(localTime) => onChange({ ...values, localTime })}
          />
          <TextField
            name="interview-zone"
            label="Timezone, for example Europe/Berlin"
            value={values.timeZone}
            maxLength={100}
            required
            error={errors.timeZone}
            onChange={(timeZone) => onChange({ ...values, timeZone })}
          />
          <TextField
            name="interview-offset"
            label="UTC offset on that date, for example +01:00"
            value={values.utcOffset}
            maxLength={6}
            required
            error={errors.utcOffset}
            onChange={(utcOffset) => onChange({ ...values, utcOffset })}
          />
          <p className="full activity-help">
            The timezone defaults to this computer. The offset starts with today's offset: review it for the interview date.
            During a repeated clock hour, the offset selects the intended occurrence. Nonexistent local times are rejected.
          </p>
          <TextField
            name="interview-notes"
            label="Notes"
            value={values.notes}
            maxLength={10000}
            multiline
            error={errors.notes}
            onChange={(notes) => onChange({ ...values, notes })}
          />
        </div>
      </fieldset>
      <footer>
        <button type="button" className="secondary" disabled={isBusy} onClick={onCancel}>Cancel</button>
        <button type="submit" disabled={isBusy}>{isBusy ? 'Saving…' : 'Save interview'}</button>
      </footer>
    </form>
  );
}
