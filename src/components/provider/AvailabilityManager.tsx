import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { AvailabilitySlot } from '../../types';
import { CheckCircle2, Save } from 'lucide-react';

const DAYS_NAMES = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

export const AvailabilityManager: React.FC = () => {
  const { availability, updateAvailabilitySlots } = useApp();
  const [localSlots, setLocalSlots] = useState<AvailabilitySlot[]>(availability);
  const [hasSaved, setHasSaved] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  const updateSlot = (dayIndex: number, patch: Partial<AvailabilitySlot>) => {
    setLocalSlots((prev) => prev.map((slot) => (slot.dayOfWeek === dayIndex ? { ...slot, ...patch } : slot)));
    setHasSaved(false);
    setIsDirty(true);
  };

  const handleSave = () => {
    updateAvailabilitySlots(localSlots);
    setHasSaved(true);
    setIsDirty(false);
    setTimeout(() => setHasSaved(false), 3000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-ink tracking-tight">Agenda</h2>
          <p className="text-sm text-muted mt-0.5">Defina os dias e horários em que sua equipe atende.</p>
        </div>

        <button
          onClick={handleSave}
          disabled={!isDirty}
          className="px-4 py-2 bg-brand hover:bg-brand-hover disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
        >
          <Save className="w-4 h-4" />
          Salvar agenda
        </button>
      </div>

      {hasSaved && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-800 flex items-center gap-2 anim-pop">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          Agenda salva.
        </div>
      )}

      <div className="bg-surface rounded-xl border border-line overflow-hidden shadow-xs">
        <div className="divide-y divide-line">
          {localSlots.map((slot) => (
            <div
              key={slot.id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-subtle transition-colors"
            >
              <label className="flex items-center gap-3 sm:w-48 cursor-pointer">
                <input
                  type="checkbox"
                  checked={slot.isAvailable}
                  onChange={() => updateSlot(slot.dayOfWeek, { isAvailable: !slot.isAvailable })}
                  className="h-4 w-4 rounded border-line-strong accent-[var(--color-brand)]"
                />
                <span className={`text-sm font-medium ${slot.isAvailable ? 'text-ink' : 'text-faint'}`}>
                  {DAYS_NAMES[slot.dayOfWeek]}
                </span>
              </label>

              <div className="flex items-center gap-3">
                {slot.isAvailable ? (
                  <div className="flex items-center gap-2 text-sm text-ink-soft">
                    <span>das</span>
                    <input
                      type="time"
                      value={slot.startTime}
                      onChange={(e) => updateSlot(slot.dayOfWeek, { startTime: e.target.value })}
                      className="px-2 py-1 text-sm border border-line rounded-md bg-surface text-ink"
                    />
                    <span>às</span>
                    <input
                      type="time"
                      value={slot.endTime}
                      onChange={(e) => updateSlot(slot.dayOfWeek, { endTime: e.target.value })}
                      className="px-2 py-1 text-sm border border-line rounded-md bg-surface text-ink"
                    />
                  </div>
                ) : (
                  <span className="text-sm text-faint">Sem atendimento</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
