import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { configurationLabel, type AiConfiguration } from '../../../../shared/contracts/aiSettings';
import { isAiConnectionReady } from '../../settings/models/aiConnection';
import { aiSettingsClient } from '../../settings/aiSettingsClient';
import type { Application } from '../../../../shared/contracts/application';
import type { InterviewRound } from '../../../../shared/contracts/interviewPrep';
import { tailoringFrameworks, type AnswerVariant, type AnswerVariantOrigin, type QuestionSummary, type TailorAnswerRequest, type TailoringFramework } from '../../../../shared/contracts/questionBank';
import type { ActivityGuard } from '../../activity/presenters/useActivityPresenter';
import { questionBankClient } from '../../questionBank/questionBankClient';
import {
  resolveMockFramework,
  resolveMockTailorSource,
  type InterviewQuestionOption,
} from '../models/interviewWorkspace';

interface Editor {
  draftText: string;
  tailoredText: string;
  framework: TailoringFramework;
  origin: AnswerVariantOrigin;
}

interface TailorPreview {
  context: string;
  settings: string;
  label: string;
  kind: 'local' | 'cloud';
  configuration: AiConfiguration;
  settingsRevision: string;
  questionPrompt: string;
  position: string;
  requirements: string;
  jobDescription: string;
  frameworkChoice: TailoringFramework;
  request: Omit<
    TailorAnswerRequest,
    'includePosition' | 'includeRequirements' | 'includeJobDescription' | 'consentConfirmed' | 'previewContext'
  >;
}

const empty = (): Editor => ({ draftText: '', tailoredText: '', framework: 'Auto', origin: 'manual' });
const supported = (value: string): TailoringFramework => tailoringFrameworks.find(item => item === value) ?? 'Auto';

export function useMockPrepPresenter(application: Application, round: InterviewRound, question: InterviewQuestionOption | null, onGuardChange: (guard: ActivityGuard) => void) {
  const context = JSON.stringify([application.id, round, question?.source, question?.id]);
  const current = useRef(context);
  current.current = context;
  const [loadedContext, setLoadedContext] = useState('');
  const [questionSummary, setQuestionSummary] = useState<QuestionSummary | null>(null);
  const [editor, setEditor] = useState<Editor>(empty);
  const [baseline, setBaseline] = useState(() => JSON.stringify(empty()));
  const [variant, setVariant] = useState<AnswerVariant | null>(null);
  const [resolvedFramework, setResolvedFramework] = useState('');
  const [baselineFramework, setBaselineFramework] = useState('');
  const [savedAt, setSavedAt] = useState('');
  const [savedMockSnapshot, setSavedMockSnapshot] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reload, setReload] = useState(0);
  const lock = useRef(false);
  const pendingSave = useRef<{ fingerprint: string; operationId: string } | null>(null);
  const [consentOpen, setConsentOpen] = useState(false);
  const [preview, setPreview] = useState<TailorPreview | null>(null);
  const [aiConnected, setAiConnected] = useState<boolean | null>(null);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [includePosition, setIncludePosition] = useState(true);
  const [includeRequirements, setIncludeRequirements] = useState(false);
  const [includeJobDescription, setIncludeJobDescription] = useState(false);
  const ready = Boolean(question) && loadedContext === context && !loading && !error;
  const dirty = loadedContext === context && JSON.stringify(editor) !== baseline;
  useLayoutEffect(() => {
    onGuardChange({ isBusy: busy || loading, isDirty: dirty || consentOpen || replaceOpen });
  }, [busy, loading, dirty, consentOpen, replaceOpen, onGuardChange]);
  useEffect(() => () => onGuardChange({ isBusy: false, isDirty: false }), [onGuardChange]);
  useEffect(() => {
    let active = true;
    void aiSettingsClient.read()
      .then((result) => {
        if (active) setAiConnected(result.ok ? isAiConnectionReady(result.data) : false);
      })
      .catch(() => {
        if (active) setAiConnected(false);
      });
    return () => { active = false; };
  }, [reload]);
  useEffect(() => {
    let active = true;
    const key = context;
    setLoading(true); setError(''); setNotice(''); setVariant(null); setQuestionSummary(null);
    setEditor(empty()); setBaseline(JSON.stringify(empty())); setSavedAt(''); setResolvedFramework('');
    setSavedMockSnapshot(null);
    setConsentOpen(false); setReplaceOpen(false); pendingSave.current = null;
    if (!question) { setLoadedContext(key); setLoading(false); return () => { active = false; }; }
    const ref = { applicationId: application.id, round, source: question.source, questionId: question.id };
    void Promise.all([questionBankClient.listQuestions(), questionBankClient.getMockDraft(ref), questionBankClient.listVariants(question.source, question.id)])
      .then(([questions, draft, variants]) => {
        if (!active || current.current !== key) return;
        if (!questions.ok) throw new Error(questions.message);
        if (!draft.ok) throw new Error(draft.message);
        if (!variants.ok) throw new Error(variants.message);
        const selected = questions.data.find(item => item.source === question.source && item.id === question.id);
        if (!selected) throw new Error('This question is no longer available in Question Bank.');
        const saved = variants.data.find(item => item.applicationId === application.id && item.round === round) ?? null;
        const values: Editor = draft.data ? { draftText: draft.data.draftText, tailoredText: draft.data.tailoredText, framework: supported(draft.data.framework), origin: draft.data.origin }
          : { draftText: '', tailoredText: saved?.content ?? '', framework: supported(saved?.framework ?? 'Auto'), origin: saved?.origin ?? 'manual' };
        setQuestionSummary(selected); setVariant(saved); setEditor(values); setBaseline(JSON.stringify(values));
        setSavedMockSnapshot(draft.data ? JSON.stringify(values) : null);
        const resolved = saved && saved.content === values.tailoredText.trim() ? saved.resolvedFramework : '';
        setResolvedFramework(resolved); setBaselineFramework(resolved);
        setSavedAt(draft.data?.updatedAt ?? saved?.updatedAt ?? ''); setLoadedContext(key);
      }).catch(failure => { if (active && current.current === key) setError(failure instanceof Error ? failure.message : 'Could not read saved preparation.'); })
      .finally(() => { if (active && current.current === key) setLoading(false); });
    return () => { active = false; };
  }, [context, reload]);

  function tailorSourceText(): string {
    return resolveMockTailorSource(
      editor.draftText,
      questionSummary?.masterAnswer?.content ?? '',
    );
  }

  function change(change: Partial<Editor>): void {
    if (!ready || lock.current) return;
    setEditor(previous => ({ ...previous, ...change, origin: 'manual' }));
    setNotice('');
    if (change.framework) setResolvedFramework('');
  }
  async function saveMock(): Promise<void> {
    if (!question || !ready || lock.current) return;
    const key = context; const values = { ...editor };
    lock.current = true; setBusy(true); setNotice('');
    try {
      const result = await questionBankClient.saveMockDraft({ applicationId: application.id, round, source: question.source, questionId: question.id, ...values });
      if (current.current !== key) return;
      if (!result.ok) { setNotice(result.message); return; }
      setBaseline(JSON.stringify(values));
      setSavedMockSnapshot(JSON.stringify(values));
      setBaselineFramework(resolvedFramework);
      setSavedAt(result.data.updatedAt);
      setNotice('Saved for this mock interview only. The master and shared role answer are unchanged.');
    } catch { if (current.current === key) setNotice('Could not confirm the mock save. Your draft is retained; retry.'); }
    finally { lock.current = false; if (current.current === key) setBusy(false); }
  }
  async function saveVariant(confirmed = false): Promise<void> {
    if (!question || !ready || lock.current || !editor.tailoredText.trim()) return;
    const mappedFramework = resolveMockFramework(editor.framework, round);
    const effectiveFramework = resolvedFramework || mappedFramework;
    if (
      variant
      && (
        variant.content !== editor.tailoredText.trim()
        || variant.framework !== editor.framework
        || variant.resolvedFramework !== effectiveFramework
        || variant.origin !== editor.origin
      )
      && !confirmed
    ) {
      setReplaceOpen(true);
      return;
    }
    setReplaceOpen(false);
    const key = context;
    const payload = {
      applicationId: application.id,
      round,
      source: question.source,
      questionId: question.id,
      content: editor.tailoredText,
      framework: editor.framework,
      resolvedFramework: effectiveFramework,
      origin: editor.origin,
      expectedRevision: variant?.revision ?? null,
    };
    const fingerprint = JSON.stringify(payload);
    if (pendingSave.current?.fingerprint !== fingerprint) pendingSave.current = { fingerprint, operationId: crypto.randomUUID() };
    const operationId = pendingSave.current.operationId;
    lock.current = true; setBusy(true); setNotice('');
    try {
      const result = await questionBankClient.saveVariant({ ...payload, operationId });
      if (current.current !== key) return;
      if (!result.ok) { setNotice(result.message + ' Your editor is retained.'); return; }
      setVariant(result.data); setSavedAt(result.data.updatedAt); pendingSave.current = null;
      setNotice('Saved tailored answer to application prep and Question Bank. The master answer is unchanged.');
    } catch { if (current.current === key) setNotice('Could not confirm the tailored answer save. Your editor is retained; retry the same save.'); }
    finally { lock.current = false; if (current.current === key) setBusy(false); }
  }
  async function openConsent(): Promise<void> {
    if (!question || !ready || lock.current) return;
    const answerText = tailorSourceText();
    if (!answerText) {
      setNotice('Write a draft or add a master answer before tailoring with AI.');
      return;
    }
    const key = context;
    const frameworkChoice = editor.framework;
    const framework = resolveMockFramework(frameworkChoice, round);
    lock.current = true;
    setBusy(true);
    try {
      const result = await aiSettingsClient.read();
      if (current.current !== key) return;
      if (!result.ok) {
        setAiConnected(false);
        setNotice(result.message);
        return;
      }
      setAiConnected(isAiConnectionReady(result.data));
      const active = result.data.configurations.find(item => item.id === result.data.activeId);
      if (!active?.model || !isAiConnectionReady(result.data)) {
        setNotice('Choose a ready, active AI provider and model in Settings before tailoring.');
        return;
      }
      setPreview({
        context: key,
        settings: JSON.stringify([result.data.revision, active]),
        label: configurationLabel(active),
        kind: active.kind,
        configuration: active,
        settingsRevision: result.data.revision,
        questionPrompt: questionSummary?.prompt ?? question.prompt,
        position: application.position,
        requirements: application.positionRequirement,
        jobDescription: application.jobDescription,
        frameworkChoice,
        request: {
          applicationId: application.id,
          round,
          source: question.source,
          questionId: question.id,
          answerText,
          framework,
        },
      });
      setConsentOpen(true);
    } catch {
      if (current.current === key) {
        setAiConnected(false);
        setNotice('Could not read the active AI configuration. Nothing was sent.');
      }
    } finally {
      lock.current = false;
      if (current.current === key) setBusy(false);
    }
  }

  async function tailor(): Promise<void> {
    if (!question || !ready || lock.current || !preview) return;
    const answerText = tailorSourceText();
    const expectedFramework = resolveMockFramework(editor.framework, round);
    if (
      preview.context !== context
      || preview.request.answerText !== answerText
      || preview.frameworkChoice !== editor.framework
      || preview.request.framework !== expectedFramework
      || preview.position !== application.position
      || preview.requirements !== application.positionRequirement
      || preview.jobDescription !== application.jobDescription
    ) {
      setConsentOpen(false);
      setNotice('The request changed. Open the AI preview again.');
      return;
    }
    const key = context;
    setConsentOpen(false);
    lock.current = true;
    setBusy(true);
    setNotice('');
    try {
      const settings = await aiSettingsClient.read();
      if (current.current !== key) return;
      if (!settings.ok) {
        setAiConnected(false);
        setNotice(settings.message);
        return;
      }
      setAiConnected(isAiConnectionReady(settings.data));
      const active = settings.data.configurations.find(item => item.id === settings.data.activeId);
      if (!active || JSON.stringify([settings.data.revision, active]) !== preview.settings) {
        setNotice('The active AI configuration changed. Review a new preview before sending.');
        return;
      }
      const result = await questionBankClient.tailorAnswer({
        ...preview.request,
        includePosition,
        includeRequirements,
        includeJobDescription,
        consentConfirmed: true,
        previewContext: {
          configuration: preview.configuration,
          settingsRevision: preview.settingsRevision,
          questionPrompt: preview.questionPrompt,
          position: preview.position,
          positionRequirement: preview.requirements,
          jobDescription: preview.jobDescription,
        },
      });
      if (current.current !== key) return;
      if (!result.ok) {
        setNotice(result.message);
        return;
      }
      setEditor(previous => ({ ...previous, tailoredText: result.data.tailoredAnswer, origin: 'ai' }));
      setResolvedFramework(result.data.framework);
      setNotice([
        'Draft generated with ' + result.data.providerLabel + ' using ' + result.data.framework + '. Review before saving.',
        ...result.data.warnings,
      ].join(' '));
    } catch {
      if (current.current === key) setNotice('AI tailoring failed. Your existing draft is retained.');
    } finally {
      lock.current = false;
      if (current.current === key) setBusy(false);
    }
  }

  function useMaster(): void {
    const masterContent = questionSummary?.masterAnswer?.content ?? '';
    if (!masterContent.trim()) return;
    change({ draftText: masterContent });
    setNotice('Master answer copied into your draft. The master answer is unchanged.');
  }

  function loadVariant(): void {
    if (!variant || !ready || lock.current) return;
    setEditor(previous => ({
      ...previous,
      tailoredText: variant.content,
      framework: supported(variant.framework),
      origin: variant.origin,
    }));
    setResolvedFramework(variant.resolvedFramework);
    setNotice('Loaded the saved application prep answer. Your talking points were retained.');
  }

  function discardChanges(): void {
    setEditor(JSON.parse(baseline) as Editor);
    setResolvedFramework(baselineFramework);
  }

  const mockSaved = savedMockSnapshot !== null && JSON.stringify(editor) === savedMockSnapshot;
  const effectiveFramework = resolvedFramework || resolveMockFramework(editor.framework, round);
  const positionSaved = Boolean(
    variant
      && variant.content === editor.tailoredText.trim()
      && variant.framework === editor.framework
      && variant.resolvedFramework === effectiveFramework
      && variant.origin === editor.origin,
  );

  return {
    ...editor,
    questionSummary,
    variant,
    savedAt,
    loading,
    busy,
    ready,
    dirty,
    error,
    notice,
    consentOpen,
    replaceOpen,
    includePosition,
    includeRequirements,
    includeJobDescription,
    setIncludePosition,
    setIncludeRequirements,
    setIncludeJobDescription,
    setConsentOpen,
    setReplaceOpen,
    preview,
    aiConnected,
    openConsent,
    change,
    saveMock,
    saveVariant,
    tailor,
    useMaster,
    loadVariant,
    discardChanges,
    retry: () => setReload(value => value + 1),
    dismissNotice: () => setNotice(''),
    canTailor: ready && Boolean(tailorSourceText()),
    mockSaved,
    positionSaved,
  };
}
export type MockPrepPresenter = ReturnType<typeof useMockPrepPresenter>;
