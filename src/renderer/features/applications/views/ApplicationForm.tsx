import type { JSX } from 'react';
import {
  applicationInput, statuses, interviewStages, locationCategories, workModes, submissionRoutes,
  companyTypes, employmentTypes, languageOptions, type ApplicationInput,
} from '../../../../shared/contracts/application';
import { TextField } from '../../../components/ui/TextField';
import { SelectField } from '../../../components/ui/SelectField';
import type { ChangeApplicationField } from '../presenters/useApplicationsPresenter';

interface ApplicationFormProps {
  values: ApplicationInput;
  errors: Record<string, string>;
  saveError: string;
  isEditing: boolean;
  isSaving: boolean;
  isDisabled: boolean;
  onChange: ChangeApplicationField;
  onSave: () => void;
  onCancel: () => void;
  onDelete: () => void;
}

export function ApplicationForm({
  values, errors, saveError, isEditing, isSaving, isDisabled,
  onChange, onSave, onCancel, onDelete,
}: ApplicationFormProps): JSX.Element {
  let saveLabel = saveError ? 'Retry save' : 'Save application';
  if (isSaving) saveLabel = 'Saving…';

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <div className="form-heading">
        <h2>{isEditing ? 'Edit application' : 'Create application'}</h2>
        {isEditing && (
          <button type="button" className="danger" disabled={isDisabled} onClick={onDelete}>
            Delete
          </button>
        )}
      </div>
      {saveError && <p role="alert" className="alert">{saveError}</p>}
      <fieldset className="form-fields" disabled={isDisabled}>
        <legend className="sr-only">Application details</legend>
        <div className="fields">
          <TextField
            name="position"
            label="Position"
            value={values.position}
            maxLength={200}
            required
            error={errors.position}
            onChange={(value) => onChange('position', value)}
          />
          <TextField
            name="company"
            label="Company"
            value={values.company}
            maxLength={200}
            required
            error={errors.company}
            onChange={(value) => onChange('company', value)}
          />
          <SelectField
            name="status"
            label="Status *"
            value={values.status}
            options={statuses}
            optional={false}
            error={errors.status}
            onChange={(value) => onChange('status', applicationInput.shape.status.parse(value))}
          />
          {values.status === 'Interview' && (
            <SelectField
              name="interviewStage"
              label="Current interview stage"
              value={values.interviewStage}
              options={interviewStages}
              error={errors.interviewStage}
              onChange={(value) => onChange('interviewStage', applicationInput.shape.interviewStage.parse(value))}
            />
          )}
          <TextField
            name="location"
            label="Location"
            value={values.location}
            maxLength={300}
            error={errors.location}
            onChange={(value) => onChange('location', value)}
          />
          <label htmlFor="appliedDate">
            Applied date
            <input
              id="appliedDate"
              type="date"
              value={values.appliedDate}
              aria-invalid={Boolean(errors.appliedDate)}
              aria-describedby={errors.appliedDate ? 'appliedDate-error' : undefined}
              onChange={(event) => onChange('appliedDate', event.target.value)}
            />
            {errors.appliedDate && <span className="field-error" id="appliedDate-error">{errors.appliedDate}</span>}
          </label>
          <label htmlFor="deadline">
            Deadline
            <input
              id="deadline"
              type="date"
              value={values.deadline}
              aria-invalid={Boolean(errors.deadline)}
              aria-describedby={errors.deadline ? 'deadline-error' : undefined}
              onChange={(event) => onChange('deadline', event.target.value)}
            />
            {errors.deadline && <span className="field-error" id="deadline-error">{errors.deadline}</span>}
          </label>
          <SelectField
            name="locationCategory"
            label="Location category"
            value={values.locationCategory}
            options={locationCategories}
            error={errors.locationCategory}
            onChange={(value) => onChange('locationCategory', applicationInput.shape.locationCategory.parse(value))}
          />
          <SelectField
            name="workMode"
            label="Work mode"
            value={values.workMode}
            options={workModes}
            error={errors.workMode}
            onChange={(value) => onChange('workMode', applicationInput.shape.workMode.parse(value))}
          />
          <SelectField
            name="submissionRoute"
            label="Submission route"
            value={values.submissionRoute}
            options={submissionRoutes}
            error={errors.submissionRoute}
            onChange={(value) => onChange('submissionRoute', applicationInput.shape.submissionRoute.parse(value))}
          />
          <SelectField
            name="companyType"
            label="Company type"
            value={values.companyType}
            options={companyTypes}
            error={errors.companyType}
            onChange={(value) => onChange('companyType', applicationInput.shape.companyType.parse(value))}
          />
          <SelectField
            name="employmentType"
            label="Employment type"
            value={values.employmentType}
            options={employmentTypes}
            error={errors.employmentType}
            onChange={(value) => onChange('employmentType', applicationInput.shape.employmentType.parse(value))}
          />
          <TextField
            name="applicationLink"
            label="Application link (HTTPS)"
            value={values.applicationLink}
            maxLength={2048}
            fullWidth
            error={errors.applicationLink}
            onChange={(value) => onChange('applicationLink', value)}
          />
          <fieldset
            className="languages full"
            aria-describedby={errors.requiredLanguages ? 'requiredLanguages-error' : undefined}
          >
            <legend>Required languages</legend>
            {languageOptions.map((language) => (
              <label key={language}>
                <input
                  type="checkbox"
                  checked={values.requiredLanguages.includes(language)}
                  onChange={(event) => onChange('requiredLanguages', event.target.checked
                    ? [...values.requiredLanguages, language]
                    : values.requiredLanguages.filter((selected) => selected !== language))}
                />
                {language}
              </label>
            ))}
            {errors.requiredLanguages && (
              <span className="field-error" id="requiredLanguages-error">
                {errors.requiredLanguages}
              </span>
            )}
          </fieldset>
          <TextField
            name="positionRequirement"
            label="Position requirements"
            value={values.positionRequirement}
            maxLength={30000}
            multiline
            error={errors.positionRequirement}
            onChange={(value) => onChange('positionRequirement', value)}
          />
          <TextField
            name="jobDescription"
            label="Job description"
            value={values.jobDescription}
            maxLength={30000}
            multiline
            error={errors.jobDescription}
            onChange={(value) => onChange('jobDescription', value)}
          />
        </div>
      </fieldset>
      <footer className="actions">
        <button type="button" className="secondary" disabled={isDisabled} onClick={onCancel}>Cancel</button>
        <button type="submit" disabled={isDisabled}>{saveLabel}</button>
      </footer>
    </form>
  );
}
