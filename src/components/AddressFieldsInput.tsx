import React, { useState, useRef } from 'react';
import { MapPin, Search, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { cn } from '../lib/utils';
import {
  StructuredAddress,
  formatCEP,
  lookupAddressByCEP,
} from '../utils/brFormatters';
import { sanitizeAddressFieldValues } from '../utils/registrationAssistantHelpers';

interface AddressFieldsInputProps {
  value: StructuredAddress;
  onChange: (next: StructuredAddress) => void;
  required?: boolean;
  isDark?: boolean;
  compact?: boolean;
}

export const AddressFieldsInput: React.FC<AddressFieldsInputProps> = ({
  value,
  onChange,
  required = false,
  isDark = true,
  compact = false,
}) => {
  const [isSearchingCep, setIsSearchingCep] = useState(false);
  const [cepFeedback, setCepFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const lastFetchedCepRef = useRef<string>('');

  const handleCepSearch = async (cepToSearch: string) => {
    const digits = cepToSearch.replace(/\D/g, '');
    if (digits.length !== 8) {
      setCepFeedback({
        type: 'error',
        message: 'Informe os 8 dígitos do CEP para pesquisar.',
      });
      return;
    }

    setIsSearchingCep(true);
    setCepFeedback(null);
    lastFetchedCepRef.current = digits;

    const found = await lookupAddressByCEP(digits);
    setIsSearchingCep(false);

    if (found) {
      const sanitized = sanitizeAddressFieldValues(found, {
        existingCity: value.city,
        existingState: value.state,
        formatCepOutput: true
      });
      const resolvedCity = sanitized.city || value.city;
      const resolvedState = sanitized.state || value.state;
      const resolvedStreet = sanitized.street || value.street;
      const resolvedNeighborhood = sanitized.neighborhood || value.neighborhood;

      onChange({
        ...value,
        cep: sanitized.cep || found.cep,
        street: resolvedStreet,
        neighborhood: resolvedNeighborhood,
        city: resolvedCity,
        state: resolvedState,
      });

      const missingParts: string[] = [];
      if (!resolvedStreet) missingParts.push('rua');
      if (!resolvedNeighborhood) missingParts.push('bairro');
      if (!value.number.trim()) missingParts.push('número');

      setCepFeedback({
        type: 'success',
        message:
          missingParts.length === 0
            ? `Endereço localizado: ${resolvedCity}/${resolvedState}`
            : `Cidade localizada: ${resolvedCity}/${resolvedState} — complete ${missingParts.join(', ')}`,
      });
    } else {
      setCepFeedback({
        type: 'error',
        message: 'CEP não encontrado. Preencha os campos abaixo manualmente.',
      });
    }
  };

  const handleCepChange = (raw: string) => {
    const formatted = formatCEP(raw);
    const digits = formatted.replace(/\D/g, '');
    onChange({ ...value, cep: formatted });

    if (digits.length < 8) {
      setCepFeedback(null);
      lastFetchedCepRef.current = '';
    } else if (digits.length === 8 && lastFetchedCepRef.current !== digits) {
      handleCepSearch(digits);
    }
  };

  const inputClass = cn(
    'w-full rounded-xl border outline-none transition-colors text-base sm:text-sm',
    compact ? 'px-3.5 py-2.5' : 'px-3.5 py-3',
    isDark
      ? 'bg-white/[0.035] border-white/[0.12] focus:border-white/55 focus:bg-white/[0.05] text-white placeholder:text-zinc-500'
      : 'bg-slate-50/80 border-slate-300/90 focus:bg-white focus:border-slate-900 text-slate-900 placeholder:text-slate-400'
  );

  const labelClass = cn(
    'text-[11px] font-semibold tracking-[0.01em] block',
    isDark ? 'text-zinc-300' : 'text-slate-700'
  );

  return (
    <div className="space-y-3.5">
      {/* CEP + Search button */}
      <div className="space-y-1.5">
        <label className={labelClass}>CEP</label>
        <div className="flex gap-2">
          <div className="relative flex-1 min-w-0">
            <MapPin className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              inputMode="numeric"
              value={value.cep}
              onChange={(e) => handleCepChange(e.target.value)}
              placeholder="00000-000"
              maxLength={9}
              className={cn(inputClass, 'pl-10 font-mono')}
            />
          </div>
          <button
            type="button"
            disabled={isSearchingCep}
            onClick={() => handleCepSearch(value.cep)}
            className={cn(
              'px-3.5 sm:px-4 rounded-xl border font-semibold text-xs flex items-center gap-1.5 transition-colors active:scale-[0.98] shrink-0 whitespace-nowrap',
              isSearchingCep
                ? isDark
                  ? 'opacity-70 cursor-wait bg-white/10 border-white/25 text-white'
                  : 'opacity-70 cursor-wait bg-slate-200 border-slate-300 text-slate-800'
                : isDark
                ? 'bg-white/[0.07] hover:bg-white text-zinc-100 hover:text-black border-white/[0.2]'
                : 'bg-slate-900 hover:bg-black text-white border-slate-900'
            )}
          >
            {isSearchingCep ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Buscando</span>
              </>
            ) : (
              <>
                <Search className="w-3.5 h-3.5" />
                <span>Buscar CEP</span>
              </>
            )}
          </button>
        </div>

        <p className={cn('text-[11px] leading-snug', isDark ? 'text-zinc-500' : 'text-slate-500')}>
          Preenchimento automático de cidade e endereço.
        </p>

        {cepFeedback && (
          <div
            className={cn(
              'flex items-center gap-1.5 text-[11px] font-medium pt-0.5',
              cepFeedback.type === 'success'
                ? isDark ? 'text-zinc-200' : 'text-slate-700'
                : 'text-red-400'
            )}
          >
            {cepFeedback.type === 'success' ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{cepFeedback.message}</span>
          </div>
        )}
      </div>

      {/* Rua & Número */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="sm:col-span-3 space-y-1.5">
          <label className={labelClass}>
            Rua / Logradouro {required && '*'}
          </label>
          <input
            type="text"
            required={required}
            value={value.street}
            onChange={(e) => onChange({ ...value, street: e.target.value })}
            placeholder="Ex: Rua das Flores, Av. Brasil..."
            className={inputClass}
          />
        </div>

        <div className="space-y-1.5">
          <label className={labelClass}>
            Número {required && '*'}
          </label>
          <input
            type="text"
            required={required}
            value={value.number}
            onChange={(e) => onChange({ ...value, number: e.target.value })}
            placeholder="Ex: 123 ou S/N"
            className={inputClass}
          />
        </div>
      </div>

      {/* Bairro & Complemento */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className={labelClass}>
            Bairro {required && '*'}
          </label>
          <input
            type="text"
            required={required}
            value={value.neighborhood}
            onChange={(e) => onChange({ ...value, neighborhood: e.target.value })}
            placeholder="Ex: Centro"
            className={inputClass}
          />
        </div>

        <div className="space-y-1.5">
          <label className={labelClass}>Complemento (opcional)</label>
          <input
            type="text"
            value={value.complement}
            onChange={(e) => onChange({ ...value, complement: e.target.value })}
            placeholder="Casa, Apto, Quadra, Lote..."
            className={inputClass}
          />
        </div>
      </div>

      {/* Cidade & Estado (UF) */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="sm:col-span-3 space-y-1.5">
          <label className={labelClass}>
            Cidade {required && '*'}
          </label>
          <input
            type="text"
            required={required}
            value={value.city}
            onChange={(e) => onChange({ ...value, city: e.target.value })}
            placeholder="Ex: São Paulo"
            className={inputClass}
          />
        </div>

        <div className="space-y-1.5">
          <label className={labelClass}>UF {required && '*'}</label>
          <input
            type="text"
            required={required}
            maxLength={2}
            value={value.state}
            onChange={(e) =>
              onChange({
                ...value,
                state: e.target.value.replace(/[^a-zA-Z]/g, '').toUpperCase(),
              })
            }
            placeholder="SP"
            className={cn(inputClass, 'uppercase text-center font-mono')}
          />
        </div>
      </div>
    </div>
  );
};
