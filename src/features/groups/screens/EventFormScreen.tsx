import React, { useLayoutEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Button, Chip, ErrorState, Skeleton, Text, TextField } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { i18n } from '@shared/i18n';
import { useIsOnline } from '@shared/offline/network';
import { formatDay, formatTime } from '@shared/utils/format';
import { uuidv4 } from '@shared/utils/id';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useCreateEvent, useEvent, useGroup, useUpdateEvent, type EventFields, type GroupEvent } from '../api';
import { Stepper } from '../components/Stepper';

type Props = NativeStackScreenProps<RootStackParamList, 'EventForm'>;

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const DURATIONS = [null, 1, 2, 3, 4] as const;
type Duration = (typeof DURATIONS)[number];

// Mirrors the server rules (lengths after trimming; startsAt in the future,
// checked separately since it isn't a text field).
const schema = z.object({
  title: z
    .string()
    .trim()
    .min(3, { error: () => i18n.t('events:form.titleTooShort') })
    .max(80, { error: () => i18n.t('events:form.titleTooLong') }),
  location: z
    .string()
    .trim()
    .min(1, { error: () => i18n.t('events:form.locationRequired') })
    .max(120, { error: () => i18n.t('events:form.locationTooLong') }),
  city: z
    .string()
    .trim()
    .min(1, { error: () => i18n.t('events:form.cityRequired') })
    .max(60, { error: () => i18n.t('events:form.cityTooLong') }),
  description: z
    .string()
    .trim()
    .max(1000, { error: () => i18n.t('events:form.descriptionTooLong') }),
});

type FormValues = z.infer<typeof schema>;
type When = { start: Date; duration: Duration };

/** Tomorrow at 18:00 (local time). */
function defaultStart(now = Date.now()): Date {
  const start = new Date(now + DAY);
  start.setHours(18, 0, 0, 0);
  return start;
}

const toFields = (values: FormValues, when: When): EventFields => ({
  title: values.title,
  location: values.location,
  city: values.city,
  description: values.description || null,
  startsAt: when.start.toISOString(),
  endsAt: when.duration ? new Date(when.start.getTime() + when.duration * HOUR).toISOString() : null,
});

/** The duration chip for an existing event (rounded to whole hours, if it's one of the offered ones). */
function durationOf(event: GroupEvent): Duration {
  if (!event.endsAt) return null;
  const hours = Math.round((Date.parse(event.endsAt) - Date.parse(event.startsAt)) / HOUR);
  return (DURATIONS.find(d => d === hours) ?? null) as Duration;
}

export function EventFormScreen({ navigation, route }: Props) {
  const { t } = useTranslation('events');
  const params = route.params;
  const isEdit = 'eventId' in params;

  useLayoutEffect(() => {
    navigation.setOptions({ title: isEdit ? t('form.editTitle') : t('form.newTitle') });
  }, [navigation, isEdit, t]);

  if ('eventId' in params) return <EditEvent eventId={params.eventId} onSaved={() => navigation.goBack()} />;
  return <CreateEvent groupId={params.groupId} onCreated={id => navigation.replace('EventDetail', { eventId: id })} />;
}

function CreateEvent({ groupId, onCreated }: { groupId: string; onCreated: (eventId: string) => void }) {
  const { t } = useTranslation('events');
  const group = useGroup(groupId);
  const create = useCreateEvent(groupId);
  // One client id per draft: retrying after a lost response can't plan it twice.
  const [draftId] = useState(uuidv4);
  return (
    <EventForm
      intro={group.data ? t('form.intro', { name: group.data.name }) : undefined}
      notice={group.data && !group.data.myRole ? t('form.notMember') : undefined}
      defaultValues={{ title: '', location: '', city: '', description: '' }}
      defaultWhen={{ start: defaultStart(), duration: 3 }}
      submitLabel={t('form.create')}
      submitting={create.isPending}
      error={create.error}
      onSubmit={(values, when) => create.mutate({ id: draftId, ...toFields(values, when) }, { onSuccess: e => onCreated(e.id) })}
    />
  );
}

function EditEvent({ eventId, onSaved }: { eventId: string; onSaved: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation(['events', 'common']);
  const event = useEvent(eventId);
  const update = useUpdateEvent(eventId);

  if (event.isError && !event.data) {
    return <ErrorState message={apiErrorMessage(event.error)} onRetry={() => void event.refetch()} />;
  }
  if (!event.data) {
    return (
      <View style={{ padding: theme.spacing.lg }} accessibilityLabel={t('detail.loading')}>
        <Skeleton height={44} />
      </View>
    );
  }
  const e = event.data;
  return (
    <EventForm
      defaultValues={{ title: e.title, location: e.location, city: e.city, description: e.description ?? '' }}
      defaultWhen={{ start: new Date(e.startsAt), duration: durationOf(e) }}
      originalStart={e.startsAt}
      submitLabel={t('common:actions.save')}
      submitting={update.isPending}
      error={update.error}
      onSubmit={(values, when) => {
        const fields = toFields(values, when);
        // An unchanged start may already be in the past; only send it when it moved.
        const { startsAt, ...rest } = fields;
        update.mutate(startsAt === new Date(e.startsAt).toISOString() ? rest : fields, { onSuccess: onSaved });
      }}
    />
  );
}

type EventFormProps = {
  intro?: string;
  notice?: string;
  defaultValues: FormValues;
  defaultWhen: When;
  /** Editing: the saved start, which may stay as it is even if it's past. */
  originalStart?: string;
  submitLabel: string;
  submitting: boolean;
  error: unknown;
  onSubmit: (values: FormValues, when: When) => void;
};

function EventForm({ intro, notice, defaultValues, defaultWhen, originalStart, submitLabel, submitting, error, onSubmit }: EventFormProps) {
  const theme = useTheme();
  const { t } = useTranslation('events');
  const online = useIsOnline();
  const [when, setWhen] = useState<When>(defaultWhen);
  const [triedSubmit, setTriedSubmit] = useState(false);
  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues });

  const startUnchanged = originalStart !== undefined && when.start.toISOString() === new Date(originalStart).toISOString();
  const inThePast = when.start.getTime() <= Date.now() && !startUnchanged;
  const shift = (ms: number) => setWhen(w => ({ ...w, start: new Date(w.start.getTime() + ms) }));
  const submit = () => {
    setTriedSubmit(true);
    if (inThePast) return;
    void handleSubmit(values => onSubmit(values, when))();
  };

  const textField = (name: keyof FormValues, label: string, placeholder: string, extra: object = {}) => (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <TextField
          label={label}
          placeholder={placeholder}
          value={field.value}
          onChangeText={field.onChange}
          onBlur={field.onBlur}
          error={errors[name]?.message}
          {...extra}
        />
      )}
    />
  );

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}>
      {intro ? <Text color="secondary">{intro}</Text> : null}
      {notice ? <Text color="danger">{notice}</Text> : null}
      {textField('title', t('form.titleLabel'), t('form.titlePlaceholder'), { autoFocus: !defaultValues.title, maxLength: 80 })}

      <Stepper
        label={t('form.date')}
        value={formatDay(when.start.toISOString())}
        before={[
          { label: t('form.earlierWeek'), symbol: '«', onPress: () => shift(-7 * DAY) },
          { label: t('form.earlierDay'), symbol: '‹', onPress: () => shift(-DAY) },
        ]}
        after={[
          { label: t('form.laterDay'), symbol: '›', onPress: () => shift(DAY) },
          { label: t('form.laterWeek'), symbol: '»', onPress: () => shift(7 * DAY) },
        ]}
      />
      <Stepper
        label={t('form.time')}
        value={formatTime(when.start.toISOString())}
        before={[{ label: t('form.earlierTime'), symbol: '−', onPress: () => shift(-30 * MINUTE) }]}
        after={[{ label: t('form.laterTime'), symbol: '+', onPress: () => shift(30 * MINUTE) }]}
      />
      {inThePast && triedSubmit ? <Text color="danger">{t('form.inThePast')}</Text> : null}

      <View style={{ gap: theme.spacing.xs }}>
        <Text variant="caption" color="secondary">
          {t('form.duration')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }} accessibilityRole="radiogroup" accessibilityLabel={t('form.duration')}>
          {DURATIONS.map(d => (
            <Chip
              key={String(d)}
              label={d === null ? t('form.durationNone') : t('form.durationHours', { count: d })}
              selected={when.duration === d}
              onPress={() => setWhen(w => ({ ...w, duration: d }))}
            />
          ))}
        </View>
      </View>

      {textField('location', t('form.locationLabel'), t('form.locationPlaceholder'), { maxLength: 120 })}
      {textField('city', t('form.cityLabel'), '', { maxLength: 60 })}
      {textField('description', t('form.descriptionLabel'), t('form.descriptionPlaceholder'), {
        multiline: true,
        maxLength: 1000,
        style: { minHeight: 96, textAlignVertical: 'top' },
      })}

      {error ? <Text color="danger">{apiErrorMessage(error)}</Text> : null}
      {!online ? (
        <Text variant="caption" color="secondary">
          {t('form.offline')}
        </Text>
      ) : null}
      <Button label={submitLabel} loading={submitting} disabled={!online || Boolean(notice)} onPress={submit} />
    </ScrollView>
  );
}
