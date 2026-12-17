'use client';

import React, { useEffect, useState } from 'react';
import { formatDate, formatMileage } from '@/lib/formatters';
import { useToast } from '@/components/ui/toast';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { ScheduleWithStatus } from '@/components/maintenance-alerts';
import { PhotoPicker, PhotoThumb, makeThumb } from '@/components/photo-picker';
import { parsePhotos } from '@/lib/photos';
import {
  BellRing,
  Plus,
  Loader2,
  Edit,
  Trash2,
  AlertTriangle,
  Clock,
  CheckCircle2,
  HelpCircle,
  EllipsisVertical,
  History,
  X,
} from 'lucide-react';

const SCHEDULE_TYPES = [
  'Troca de óleo',
  'Conferência de óleo',
  'Calibragem de pneu',
  'Preventiva',
  'Freios',
  'Suspensão',
  'Motor',
  'Elétrica',
  'Pneus',
  'Arrefecimento',
  'Correia dentada',
  'Bateria',
  'Alinhamento e balanceamento',
  'Lavagem',
  'Seguro',
  'Corretiva',
  'Outro',
];

/** Intervalo em dias sugerido ao criar lembretes de conferência rápida. */
const SUGGESTED_DAYS: Record<string, string> = {
  'Conferência de óleo': '15',
  'Calibragem de pneu': '15',
};

/** Parcelas e seguro: a data vem da aba própria, então não há o que registrar aqui. */
const isBill = (type: string) => /^(Financiamento|Empréstimo|Seguro)/.test(type);

const apiError = (data: any, fallback: string): string =>
  (Object.values(data.details ?? {}).flat()[0] as string) || data.error || fallback;

/** Data local de hoje em AAAA-MM-DD (toISOString viraria o dia à noite no Brasil). */
const todayISO = () => new Date().toLocaleDateString('sv-SE');

const statusConfig = {
  atrasado: { label: 'Atrasada', icon: AlertTriangle, badge: 'bg-red-100 text-red-700', iconColor: 'text-red-600' },
  proximo: { label: 'Vence em breve', icon: Clock, badge: 'bg-amber-100 text-amber-700', iconColor: 'text-amber-600' },
  ok: { label: 'Em dia', icon: CheckCircle2, badge: 'bg-emerald-100 text-emerald-700', iconColor: 'text-emerald-600' },
  sem_referencia: { label: 'Sem referência', icon: HelpCircle, badge: 'bg-slate-100 text-slate-600', iconColor: 'text-slate-400' },
} as const;

interface HistoryEntry {
  id: string;
  kind: 'registro' | 'manutencao' | 'lavagem';
  date: string;
  mileage: number | null;
  note: string | null;
  thumbData: string | null;
  hasPhotos: boolean;
}

const HISTORY_LABEL = { registro: 'Registro', manutencao: 'Manutenção', lavagem: 'Lavagem' } as const;

const loadLogPhotos = async (id: string) => {
  const res = await fetch(`/api/schedule-logs/${id}`);
  if (!res.ok) throw new Error('Erro ao carregar as fotos.');
  return parsePhotos((await res.json()).photoData);
};

interface ScheduleFormState {
  type: string;
  description: string;
  intervalKm: string;
  intervalDays: string;
  intervalMonths: string;
  lastDoneMileage: string;
  lastDoneDate: string;
}

const emptyForm: ScheduleFormState = {
  type: 'Troca de óleo',
  description: '',
  intervalKm: '',
  intervalDays: '',
  intervalMonths: '',
  lastDoneMileage: '',
  lastDoneDate: '',
};

/** Troca o tipo e ajusta o intervalo sugerido, sem apagar o que a pessoa digitou. */
function withType(form: ScheduleFormState, type: string): ScheduleFormState {
  const typed = form.intervalDays && form.intervalDays !== SUGGESTED_DAYS[form.type];
  return { ...form, type, intervalDays: typed ? form.intervalDays : SUGGESTED_DAYS[type] ?? '' };
}

export function SchedulesPanel({
  carId,
  currentMileage,
  fillHeight = false,
}: {
  carId: string;
  currentMileage: number;
  fillHeight?: boolean;
}) {
  const { toast } = useToast();
  const { confirm } = useConfirm();

  const [schedules, setSchedules] = useState<ScheduleWithStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [editing, setEditing] = useState<ScheduleWithStatus | null>(null);
  const [form, setForm] = useState<ScheduleFormState>(emptyForm);
  const [photos, setPhotos] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [registering, setRegistering] = useState<ScheduleWithStatus | null>(null);
  const [done, setDone] = useState({ date: '', mileage: '' });
  const [historyOf, setHistoryOf] = useState<ScheduleWithStatus | null>(null);
  // null = carregando
  const [history, setHistory] = useState<HistoryEntry[] | null>(null);

  // Só existe um lembrete por tipo em cada carro
  const usedTypes = schedules.filter((s) => s.id !== editing?.id).map((s) => s.type);

  const fetchSchedules = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/cars/${carId}/schedules`);
      if (res.ok) {
        setSchedules(await res.json());
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSchedules();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carId]);

  const refresh = () => {
    fetchSchedules();
    window.dispatchEvent(new Event('schedules-changed'));
  };

  const openRegister = (schedule: ScheduleWithStatus) => {
    setRegistering(schedule);
    setDone({ date: todayISO(), mileage: currentMileage ? String(currentMileage) : '' });
    setPhotos([]);
    setFormError(null);
  };

  const openHistory = async (schedule: ScheduleWithStatus) => {
    setHistoryOf(schedule);
    setHistory(null);
    try {
      const res = await fetch(`/api/schedules/${schedule.id}/history`);
      if (!res.ok) throw new Error(apiError(await res.json(), 'Erro ao carregar o histórico.'));
      setHistory(await res.json());
    } catch (err: any) {
      setHistoryOf(null);
      toast(err.message || 'Erro ao carregar o histórico.', 'error');
    }
  };

  const handleDeleteLog = async (entry: HistoryEntry) => {
    const ok = await confirm({
      title: 'Excluir registro',
      message: `Deseja excluir o registro de ${formatDate(entry.date)}? O próximo aviso será recalculado.`,
    });
    if (!ok) return;
    try {
      const res = await fetch(`/api/schedule-logs/${entry.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error(apiError(await res.json(), 'Erro ao excluir o registro.'));
      setHistory((prev) => prev && prev.filter((h) => h.id !== entry.id));
      toast('Registro excluído.');
      refresh();
    } catch (err: any) {
      toast(err.message || 'Erro ao excluir o registro.', 'error');
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!registering) return;
    setFormError(null);
    try {
      setSubmitting(true);
      const res = await fetch(`/api/schedules/${registering.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: done.date,
          mileage: done.mileage ? Number(done.mileage) : null,
          photos,
          thumb: await makeThumb(photos),
        }),
      });
      if (!res.ok) throw new Error(apiError(await res.json(), 'Erro ao registrar.'));
      toast(`${registering.type}: registrado!`);
      setRegistering(null);
      refresh();
    } catch (err: any) {
      setFormError(err.message || 'Erro ao registrar.');
    } finally {
      setSubmitting(false);
    }
  };

  const openAdd = () => {
    setEditing(null);
    const free = SCHEDULE_TYPES.find((t) => !schedules.some((s) => s.type === t));
    setForm(withType(emptyForm, free ?? emptyForm.type));
    setPhotos([]);
    setFormError(null);
    setShowModal(true);
  };

  const openEdit = (schedule: ScheduleWithStatus) => {
    setEditing(schedule);
    setForm({
      type: schedule.type,
      description: schedule.description || '',
      intervalKm: schedule.intervalKm !== null ? String(schedule.intervalKm) : '',
      intervalDays: schedule.intervalDays != null ? String(schedule.intervalDays) : '',
      intervalMonths: schedule.intervalMonths !== null ? String(schedule.intervalMonths) : '',
      lastDoneMileage: schedule.lastDoneMileage !== null ? String(schedule.lastDoneMileage) : '',
      lastDoneDate: schedule.lastDoneDate ? schedule.lastDoneDate.slice(0, 10) : '',
    });
    setPhotos(parsePhotos(schedule.photoData));
    setFormError(null);
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.intervalKm && !form.intervalDays && !form.intervalMonths) {
      setFormError('Informe pelo menos um intervalo: km, dias ou meses.');
      return;
    }

    const payload = {
      thumb: await makeThumb(photos),
      type: form.type,
      description: form.description || null,
      intervalKm: form.intervalKm ? Number(form.intervalKm) : null,
      intervalDays: form.intervalDays ? Number(form.intervalDays) : null,
      intervalMonths: form.intervalMonths ? Number(form.intervalMonths) : null,
      lastDoneMileage: form.lastDoneMileage ? Number(form.lastDoneMileage) : null,
      lastDoneDate: form.lastDoneDate || null,
      photos,
    };

    try {
      setSubmitting(true);
      const res = editing
        ? await fetch(`/api/schedules/${editing.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
        : await fetch(`/api/cars/${carId}/schedules`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });

      if (!res.ok) {
        throw new Error(apiError(await res.json(), 'Erro ao salvar lembrete.'));
      }

      toast(editing ? 'Lembrete atualizado com sucesso!' : 'Lembrete criado com sucesso!');
      setShowModal(false);
      refresh();
    } catch (err: any) {
      setFormError(err.message || 'Erro ao salvar lembrete.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (schedule: ScheduleWithStatus) => {
    const ok = await confirm({
      title: 'Excluir lembrete',
      message: `Deseja excluir o lembrete de "${schedule.type}"? Você não receberá mais avisos e os registros feitos nele também serão apagados.`,
    });
    if (!ok) return;

    try {
      const res = await fetch(`/api/schedules/${schedule.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Erro ao excluir lembrete.');
      refresh();
      toast('Lembrete excluído.');
    } catch (err: any) {
      toast(err.message || 'Erro ao excluir lembrete.', 'error');
    }
  };

  return (
    <div
      className={`bg-white rounded-lg border border-slate-200 shadow-sm p-6 ${
        fillHeight ? 'lg:flex lg:h-full lg:min-h-0 lg:flex-col lg:overflow-hidden' : 'space-y-5'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3 gap-3 shrink-0">
        <div className="flex items-center gap-2">
          <BellRing className="h-5 w-5 text-blue-600" />
          <h2 className="font-bold text-slate-800 text-sm">Lembretes de Manutenção Preventiva</h2>
        </div>
        <button
          onClick={openAdd}
          className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-4 py-2 rounded-lg text-[12px] transition-all shadow flex items-center gap-1 hover:shadow-md shrink-0 self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" /> Novo Lembrete
        </button>
      </div>

      <p className={`text-xs text-slate-500 leading-relaxed shrink-0 ${fillHeight ? 'mt-3 mb-3' : '-mt-1'}`}>
        Conferiu o óleo ou calibrou os pneus? Toque em Registrar no lembrete e o próximo aviso é recalculado.
        Manutenções e lavagens cadastradas no histórico também contam.
      </p>

      {loading ? (
        <div className={`flex justify-center py-8 ${fillHeight ? 'lg:flex-1' : ''}`}>
          <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
        </div>
      ) : schedules.length === 0 ? (
        <div className={`py-10 text-center ${fillHeight ? 'lg:flex-1' : ''}`}>
          <BellRing className="h-10 w-10 text-slate-200 mx-auto mb-3" />
          <p className="text-slate-500 text-sm font-semibold mb-1">Nenhum lembrete configurado</p>
          <p className="text-slate-400 text-xs max-w-sm mx-auto leading-relaxed">
            Exemplo: conferência de óleo e calibragem a cada 15 dias; troca de óleo a cada 10.000 km.
            Assim que configurar, os avisos aparecerão aqui e no dashboard.
          </p>
        </div>
      ) : (
        <div className={`space-y-3 ${fillHeight ? 'lg:flex-1 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-1' : ''}`}>
          {schedules.map((s) => {
            const config = statusConfig[s.status];
            const Icon = config.icon;
            return (
              <div
                key={s.id}
                className="relative flex items-start gap-3.5 py-4 pl-4 pr-12 border border-slate-200 rounded-md hover:shadow-sm transition-all"
              >
                <Icon className={`h-5 w-5 shrink-0 mt-0.5 ${config.iconColor}`} />
                <PhotoThumb photos={parsePhotos(s.photoData)} size="w-14 h-14" />
                <div className="flex-1 min-w-0 sm:flex sm:items-center sm:justify-between sm:gap-4">
                 <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-bold text-slate-800">{s.type}</p>
                    <span className={`text-[0.65rem] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md ${config.badge}`}>
                      {config.label}
                    </span>
                  </div>
                  {s.description && <p className="text-xs text-slate-500 mt-0.5">{s.description}</p>}
                  <div className="flex items-center gap-3 flex-wrap text-xs text-slate-400 mt-1.5">
                    {!isBill(s.type) && (s.lastDate !== null || s.lastMileage !== null) && (
                      <span className="font-semibold text-slate-600">
                        Última: {[s.lastDate && formatDate(s.lastDate), s.lastMileage !== null && formatMileage(s.lastMileage)].filter(Boolean).join(' · ')}
                      </span>
                    )}
                    {s.intervalKm != null && s.intervalKm > 0 && (
                      <span>A cada {formatMileage(s.intervalKm)}</span>
                    )}
                    {s.intervalDays != null && s.intervalDays > 0 && (
                      <span>
                        A cada {s.intervalDays} dia{s.intervalDays !== 1 ? 's' : ''}
                      </span>
                    )}
                    {s.intervalMonths != null && s.intervalMonths > 0 && (
                      <span>
                        A cada {s.intervalMonths} {s.intervalMonths === 1 ? 'mês' : 'meses'}
                      </span>
                    )}
                    {s.nextDueMileage !== null && (
                      <span className="font-semibold text-slate-600">Próxima: {formatMileage(s.nextDueMileage)}</span>
                    )}
                    {s.nextDueDate !== null && (
                      <span className="font-semibold text-slate-600">Até: {formatDate(s.nextDueDate)}</span>
                    )}
                    {s.status === 'sem_referencia' && (
                      <span className="italic">
                        Toque em Registrar para informar a última vez.
                      </span>
                    )}
                  </div>
                 </div>
                  {!isBill(s.type) && (
                    <div className="mt-3 sm:mt-0 shrink-0 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openRegister(s)}
                        aria-label={`Registrar ${s.type}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-3.5 py-2 text-xs font-bold text-blue-700 transition-colors hover:bg-blue-100"
                      >
                        <CheckCircle2 className="h-4 w-4" /> Registrar
                      </button>
                      <button
                        type="button"
                        onClick={() => openHistory(s)}
                        aria-label={`Ver histórico de ${s.type}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3.5 py-2 text-xs font-bold text-slate-600 transition-colors hover:text-slate-800"
                      >
                        <History className="h-4 w-4" /> Histórico
                      </button>
                    </div>
                  )}
                </div>
                <div className="absolute right-2 top-2 z-30" data-schedule-menu={s.id}>
                  <button
                    type="button"
                    onClick={() => setOpenMenuId((current) => current === s.id ? null : s.id)}
                    className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                    aria-label={`Abrir opções de ${s.type}`}
                    aria-haspopup="menu"
                    aria-expanded={openMenuId === s.id}
                  >
                    <EllipsisVertical className="h-4 w-4" />
                  </button>

                  {openMenuId === s.id && (
                    <>
                      <button
                        type="button"
                        className="fixed inset-0 z-20 cursor-default"
                        aria-label="Fechar menu de opções"
                        onClick={() => setOpenMenuId(null)}
                      />
                      <div
                        role="menu"
                        className="absolute right-0 top-9 z-30 w-32 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
                      >
                        {/* "Financiamento: X" é gerado pela aba Financiamento e não aceita edição aqui */}
                        {SCHEDULE_TYPES.includes(s.type) && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuId(null);
                              openEdit(s);
                            }}
                            className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-blue-600"
                          >
                            <Edit className="h-3.5 w-3.5" /> Editar
                          </button>
                        )}
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenMenuId(null);
                            handleDelete(s);
                          }}
                          className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Excluir
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Histórico do lembrete */}
      {historyOf && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm"
          onClick={() => setHistoryOf(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="history-title"
            className="bg-white rounded-lg shadow-2xl max-w-md w-full p-6 max-h-[90vh] overflow-y-auto animate-fade-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 mb-4">
              <h3 id="history-title" className="font-bold text-slate-900 text-base">Histórico: {historyOf.type}</h3>
              <button
                type="button"
                onClick={() => setHistoryOf(null)}
                aria-label="Fechar histórico"
                className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {history === null ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
              </div>
            ) : history.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                Nada registrado ainda. Toque em Registrar quando fizer.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200">
                {history.map((h) => (
                  <li key={h.id} className="flex items-center gap-3 py-3">
                    <PhotoThumb
                      thumb={h.thumbData}
                      hasPhotos={h.hasPhotos}
                      loadPhotos={() => loadLogPhotos(h.id)}
                      size="w-11 h-11"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-slate-800">
                        {formatDate(h.date)}
                        {h.mileage !== null && <span className="font-medium text-slate-500"> · {formatMileage(h.mileage)}</span>}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {[HISTORY_LABEL[h.kind], h.note].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    {h.kind === 'registro' && (
                      <button
                        type="button"
                        onClick={() => handleDeleteLog(h)}
                        aria-label={`Excluir registro de ${formatDate(h.date)}`}
                        className="p-2 rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Modal de registro rápido */}
      {registering && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm"
          onClick={() => setRegistering(null)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="register-title"
            onSubmit={handleRegister}
            className="bg-white rounded-lg shadow-2xl max-w-md w-full p-6 max-h-[90vh] overflow-y-auto animate-fade-in space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 id="register-title" className="font-bold text-slate-900 text-base">Registrar: {registering.type}</h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Fica guardado no histórico do lembrete. Para anotar custo e peças, cadastre na aba {registering.type === 'Lavagem' ? 'Lavadas' : 'Manutenções'}.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="done-date" className="block text-xs font-bold text-slate-600 mb-1.5">Quando *</label>
                <input
                  id="done-date"
                  type="date"
                  required
                  max={todayISO()}
                  value={done.date}
                  onChange={(e) => setDone((d) => ({ ...d, date: e.target.value }))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-md px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                />
              </div>
              <div>
                <label htmlFor="done-mileage" className="block text-xs font-bold text-slate-600 mb-1.5">
                  Km {registering.intervalKm ? '*' : '(opcional)'}
                </label>
                <input
                  id="done-mileage"
                  type="number"
                  min="0"
                  step="any"
                  required={!!registering.intervalKm}
                  value={done.mileage}
                  onChange={(e) => setDone((d) => ({ ...d, mileage: e.target.value }))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-md px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                />
              </div>
            </div>
            <PhotoPicker
              photos={photos}
              onChange={setPhotos}
              label="Fotos"
              hint="Ex.: foto da vareta de óleo ou do pneu."
            />
            {formError && (
              <div role="alert" className="p-3 bg-red-50 text-red-700 border border-red-100 rounded-md text-xs">
                {formError}
              </div>
            )}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setRegistering(null)}
                className="px-4 py-2.5 rounded-md text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-md text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors shadow-sm disabled:opacity-60 flex items-center gap-2"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Registrar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal de criação/edição */}
      {showModal && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm"
          onClick={() => setShowModal(false)}
        >
          <div
            className="bg-white rounded-lg shadow-2xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto animate-fade-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-bold text-slate-900 text-base">
                {editing ? 'Editar Lembrete' : 'Novo Lembrete'}
              </h3>
              <button
                onClick={() => setShowModal(false)}
                className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">Tipo *</label>
                <select
                  value={form.type}
                  onChange={(e) => {
                    const type = e.target.value;
                    setForm((f) => (editing ? { ...f, type } : withType(f, type)));
                  }}
                  className="w-full bg-slate-50 border border-slate-200 rounded-md px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                >
                  {SCHEDULE_TYPES.map((t) => (
                    <option key={t} value={t} disabled={usedTypes.includes(t)}>
                      {t}{usedTypes.includes(t) ? ' (já criado)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">Descrição (opcional)</label>
                <input
                  type="text"
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder={form.type === 'Lavagem' ? 'Ex: Completa no lava-jato' : 'Ex: Óleo 5W30 sintético + filtro'}
                  maxLength={200}
                  className="w-full bg-slate-50 border border-slate-200 rounded-md px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">Intervalo (km)</label>
                  <input
                    type="number"
                    min="1"
                    value={form.intervalKm}
                    onChange={(e) => setForm((f) => ({ ...f, intervalKm: e.target.value }))}
                    placeholder="Ex: 10000"
                    className="w-full bg-slate-50 border border-slate-200 rounded-md px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">Intervalo (dias)</label>
                  <input
                    type="number"
                    min="1"
                    value={form.intervalDays}
                    onChange={(e) => setForm((f) => ({ ...f, intervalDays: e.target.value }))}
                    placeholder="Ex: 14"
                    className="w-full bg-slate-50 border border-slate-200 rounded-md px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">Intervalo (meses)</label>
                  <input
                    type="number"
                    min="1"
                    value={form.intervalMonths}
                    onChange={(e) => setForm((f) => ({ ...f, intervalMonths: e.target.value }))}
                    placeholder="Ex: 12"
                    className="w-full bg-slate-50 border border-slate-200 rounded-md px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-400 -mt-2">
                Preencha ao menos um. Se preencher mais de um, vale o que vencer primeiro.
                {form.type === 'Lavagem' && ' Para lavagem, o usual é só dias (ex.: 14).'}
              </p>

              <div className="pt-2 border-t border-slate-100">
                {/* Ao editar, a última vez vem do histórico: corrige-se por lá */}
                {!editing && (
                <>
                <p className="text-xs font-bold text-slate-600 mb-1">Última execução (opcional)</p>
                <p className="text-[11px] text-slate-400 mb-3 leading-relaxed">
                  {form.type === 'Lavagem'
                    ? 'Se ainda não registrou lavagens na aba Lavadas, informe a última vez aqui para calcular o próximo vencimento.'
                    : 'Se este serviço nunca foi registrado no histórico do app, informe quando foi feito pela última vez para o cálculo do próximo vencimento.'}
                </p>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1.5">Km na última vez</label>
                    <input
                      type="number"
                      min="0"
                      value={form.lastDoneMileage}
                      onChange={(e) => setForm((f) => ({ ...f, lastDoneMileage: e.target.value }))}
                      placeholder="Ex: 42000"
                      className="w-full bg-slate-50 border border-slate-200 rounded-md px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1.5">Data da última vez</label>
                    <input
                      type="date"
                      value={form.lastDoneDate}
                      onChange={(e) => setForm((f) => ({ ...f, lastDoneDate: e.target.value }))}
                      className="w-full bg-slate-50 border border-slate-200 rounded-md px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                    />
                  </div>
                </div>
                </>
                )}

                <div className="mt-4">
                  <PhotoPicker
                    photos={photos}
                    onChange={setPhotos}
                    label="Fotos da última conferência"
                    hint="Ex.: foto da vareta de óleo, do pneu ou da peça na última vez que conferiu."
                  />
                </div>
              </div>

              {formError && (
                <div className="p-3 bg-red-50 text-red-700 border border-red-100 rounded-md text-xs">
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2.5 rounded-md text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-md text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors shadow-sm disabled:opacity-60 flex items-center gap-2"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {editing ? 'Salvar Alterações' : 'Criar Lembrete'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
