import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { FieldError } from '../../components/FormField.jsx';
import Icon from '../../components/Icon.jsx';
import { CIE10_QUERY_MAX_LENGTH, CIE10_QUERY_MIN_LENGTH } from '../../constants/apiValues.js';
import { getCie10, searchCie10 } from '../../services/catalogsService.js';
import {
  cie10Label,
  isCie10QueryReady,
  isValidCie10Code,
  moveOptionIndex,
  normalizeCie10Code,
  normalizeCie10Query,
} from '../../utils/cie10.js';
import { getErrorMessage } from '../../utils/errors.js';

/**
 * Autocompletado de diagnóstico CIE-10.
 * - Busca desde el segundo carácter con debounce de 300 ms y descarta respuestas viejas.
 * - Navegable con flechas, Enter y Escape; anuncia estados de carga, vacío y error.
 * - Guarda el `code` en el formulario (el nombre solo se usa para mostrar la opción).
 */
export default function Cie10Search({
  id,
  value = '',
  onChange,
  disabled = false,
  error = '',
  placeholder = 'Busca por código o palabra (ej. K021 o caries)',
}) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const listId = `${inputId}-listbox`;
  const rootRef = useRef(null);
  const searchControllerRef = useRef(null);

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [selected, setSelected] = useState(null);
  const [dentalOnly, setDentalOnly] = useState(true);
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(normalizeCie10Query(query)), 300);
    return () => clearTimeout(timer);
  }, [query]);

  // Si el código llega ya guardado (o se limpia desde fuera), resuelve su nombre.
  useEffect(() => {
    if (!value) {
      setSelected(null);
      return undefined;
    }
    if (selected && normalizeCie10Code(selected.code) === normalizeCie10Code(value)) return undefined;

    let active = true;
    getCie10(value)
      .then((item) => {
        if (active) setSelected(item ?? { code: normalizeCie10Code(value), name: '' });
      })
      .catch(() => {
        if (active) setSelected({ code: normalizeCie10Code(value), name: '' });
      });
    return () => {
      active = false;
    };
  }, [value, selected?.code]);

  useEffect(() => {
    if (!open || !isCie10QueryReady(debouncedQuery)) {
      setResults([]);
      setSearchError('');
      setLoading(false);
      setActiveIndex(-1);
      return undefined;
    }

    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setSearchError('');
    searchCie10({ q: debouncedQuery, dentalOnly, signal: controller.signal })
      .then((items) => {
        if (!active) return;
        setResults(Array.isArray(items) ? items : []);
        setActiveIndex(-1);
      })
      .catch((failure) => {
        if (!active || controller.signal.aborted) return;
        setResults([]);
        setSearchError(getErrorMessage(failure));
      })
      .finally(() => {
        if (active && !controller.signal.aborted) setLoading(false);
      });
    searchControllerRef.current = controller;

    return () => {
      active = false;
      controller.abort();
      if (searchControllerRef.current === controller) searchControllerRef.current = null;
    };
  }, [open, debouncedQuery, dentalOnly]);

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setOpen(false);
        setQuery('');
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [open]);

  const displayValue = useMemo(() => {
    if (open) return query;
    if (selected) return selected.name ? cie10Label(selected) : selected.code;
    return value ? normalizeCie10Code(value) : '';
  }, [open, query, selected, value]);

  function close() {
    setOpen(false);
    setQuery('');
    setActiveIndex(-1);
  }

  function choose(item) {
    setSelected(item);
    setQuery('');
    setOpen(false);
    setActiveIndex(-1);
    onChange(item.code);
  }

  function chooseTypedCode() {
    const code = normalizeCie10Code(normalizeCie10Query(query));
    if (!isValidCie10Code(code)) return false;
    const found = results.find((item) => normalizeCie10Code(item.code) === code);
    choose(found ?? { code, name: '' });
    return true;
  }

  function handleKeyDown(event) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) setOpen(true);
      setActiveIndex((current) => moveOptionIndex(current, results.length, 1));
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) setOpen(true);
      setActiveIndex((current) => moveOptionIndex(current, results.length, -1));
      return;
    }
    if (event.key === 'Enter') {
      if (!open) return;
      event.preventDefault();
      if (activeIndex >= 0 && results[activeIndex]) choose(results[activeIndex]);
      else chooseTypedCode();
      return;
    }
    if (event.key === 'Escape') {
      if (!open) return;
      event.preventDefault();
      close();
      return;
    }
    if (event.key === 'Tab' && open) close();
  }

  function handleChange(event) {
    searchControllerRef.current?.abort();
    setQuery(event.target.value);
    setOpen(true);
    setActiveIndex(-1);
    if (selected) setSelected(null);
    if (value) onChange('');
  }

  function clear() {
    setSelected(null);
    setQuery('');
    setActiveIndex(-1);
    onChange('');
  }

  const optionId = (index) => `${listId}-option-${index}`;

  return (
    <div className="combo cie10-search" ref={rootRef}>
      <div className="cups-search__control">
        <input
          id={inputId}
          className="input"
          type="search"
          value={displayValue}
          onChange={handleChange}
          onFocus={() => {
            setOpen(true);
            setQuery('');
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          autoComplete="off"
          maxLength={CIE10_QUERY_MAX_LENGTH}
          aria-label="Diagnóstico CIE-10"
          aria-invalid={error ? 'true' : undefined}
          role="combobox"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-autocomplete="list"
          aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined}
        />
        {value && !disabled && (
          <button type="button" className="cups-search__clear" onClick={clear} aria-label="Quitar diagnóstico CIE-10">
            <Icon name="x" size={15} />
          </button>
        )}
      </div>

      {open && (
        <div className="combo__panel cups-search__panel">
          <label className="cups-search__scope">
            <input
              type="checkbox"
              checked={!dentalOnly}
              onChange={(event) => setDentalOnly(!event.target.checked)}
              disabled={disabled}
            />
            Buscar en todo el catálogo
          </label>

          {loading && <p className="combo__empty" role="status">Buscando diagnósticos CIE-10…</p>}
          {!loading && !isCie10QueryReady(debouncedQuery) && (
            <p className="combo__empty">Escribe al menos {CIE10_QUERY_MIN_LENGTH} caracteres (código o palabra).</p>
          )}
          {!loading && searchError && <p className="combo__empty" role="alert">{searchError}</p>}
          {!loading && !searchError && isCie10QueryReady(debouncedQuery) && (
            <ul className="combo__list" role="listbox" id={listId} aria-label="Diagnósticos CIE-10">
              {results.map((item, index) => (
                <li key={item.code} role="none">
                  <button
                    type="button"
                    id={optionId(index)}
                    role="option"
                    aria-selected={normalizeCie10Code(item.code) === normalizeCie10Code(value)}
                    tabIndex={-1}
                    className={`combo__option cups-search__option ${index === activeIndex ? 'combo__option--selected' : ''}`.trim()}
                    onMouseEnter={() => setActiveIndex(index)}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => choose(item)}
                  >
                    <span className="cups-search__code">{item.code}</span>
                    <span>
                      {item.name}
                      {item.is_active === false ? ' (no vigente)' : ''}
                    </span>
                  </button>
                </li>
              ))}
              {results.length === 0 && (
                <li className="combo__empty" role="status">
                  No se encontraron diagnósticos con esa búsqueda.
                </li>
              )}
            </ul>
          )}
        </div>
      )}

      <FieldError error={error} />
    </div>
  );
}
