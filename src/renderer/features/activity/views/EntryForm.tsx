import type { JSX } from 'react';
import { entryInput, entryKinds, entryKindLabels, entryStates, type EntryInput } from '../../../../shared/contracts/activity';
import { TextField } from '../../../components/ui/TextField';
import { SelectField } from '../../../components/ui/SelectField';
import { DateTimeField } from '../../../components/ui/DateTimeField';

interface EntryFormProps {
  values: EntryInput;
  errors: Record<string, string>;
  error: string;
  isEditing: boolean;
  isBusy: boolean;
  onChange: (values: EntryInput) => void;
  onSave: () => void;
  onCancel: () => void;
}

export function EntryForm({
  values, errors, error, isEditing, isBusy, onChange, onSave, onCancel,
}: EntryFormProps): JSX.Element {
  return (
    <form noValidate onSubmit={(event) => { event.preventDefault(); onSave(); }}>
      <div className="form-heading"><h3>Personal note, next step, or follow-up</h3></div>
      {error && <p className="alert" role="alert">{error}</p>}
      <fieldset className="form-fields" disabled={isBusy}>
        <legend className="sr-only">Entry details</legend>
        <div className="fields">
          <label htmlFor="entry-kind">
            Type
            <select
              id="entry-kind" value={values.kind} disabled={isEditing}
              onChange={(event) => {
                const kind = entryInput.shape.kind.parse(event.target.value);
                onChange({ ...values, kind, dueDate: kind === 'note' ? '' : values.dueDate,
                  state: kind === 'note' ? 'open' : values.state });
              }}
            >
              {entryKinds.map((kind) => <option key={kind} value={kind}>{entryKindLabels[kind]}</option>)}
            </select>
          </label>
          <TextField
            name="entry-title"
            label="Title"
            value={values.title}
            maxLength={200}
            required
            error={errors.title}
            onChange={(title) => onChange({ ...values, title })}
          />
          {values.kind !== 'note' && (
            <>
              <DateTimeField
                name="entry-due"
                label="Due date (optional)"
                type="date"
                value={values.dueDate}
                error={errors.dueDate}
                onChange={(dueDate) => onChange({ ...values, dueDate })}
              />
              <SelectField
                name="entry-state"
                label="State"
                value={values.state}
                options={entryStates}
                optional={false}
                error={errors.state}
                onChange={(value) => onChange({ ...values, state: entryInput.shape.state.parse(value) })}
              />
            </>
          )}
          <TextField
            name="entry-body"
            label="Notes"
            value={values.body}
            maxLength={10000}
            multiline
            error={errors.body}
            onChange={(body) => onChange({ ...values, body })}
          />
        </div>
      </fieldset>
      <footer>
        <button type="button" className="secondary" disabled={isBusy} onClick={onCancel}>Cancel</button>
        <button type="submit" disabled={isBusy}>{isBusy ? 'Saving…' : 'Save entry'}</button>
      </footer>
    </form>
  );
}
