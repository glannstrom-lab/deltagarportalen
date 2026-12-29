import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { MikrofonUpplysning } from '@/components/tal/MikrofonUpplysning'
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { useTranslation } from 'react-i18next';
import {
  Search, MapPin, Briefcase, X, Building2,
  ExternalLink, Filter, ChevronDown,
  Sparkles, Heart, FileText,
  Bookmark, Send,
  Trash2, CheckCircle, Clock, MessageSquare,
  Star, Mic, Train, Bell
} from '@/components/ui/icons';
import { Link, Routes, Route, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { loggaSteg } from '@/services/stegLogg';
import { searchJobs, getJobDetails, getAutocomplete, SWEDISH_MUNICIPALITIES, type PlatsbankenJob } from '@/services/arbetsformedlingenApi';
import { useSavedJobs, type SavedJob } from '@/hooks/useSavedJobs';
// AT2 (2026-09-24): samma väg som Bevakningar-fliken — ingen egen insert
import { useJobAlerts } from '@/hooks/useJobAlerts';
import { sanitizeHTMLWithLineBreaks } from '@/utils/sanitize';
import { useJobSearchFilters } from '@/hooks/useJobSearchFilters';
import { useProfileStore } from '@/stores/profileStore';
import { OccupationPicker, type OccupationSelection } from '@/components/occupation/OccupationPicker';
import { AF_REGIONS } from '@/data/afRegions';
import { buildCoverLetterUrl, buildCvAdaptUrl } from '@/utils/jobLinks';

import { PageLayout } from '@/components/layout/index';
import { useFocusMode } from '@/components/FocusModeProvider';
import { PageFocusShell } from '@/components/focus/shell/PageFocusShell';
import { FocusJobSearchWizard } from '@/components/focus/pages/FocusJobSearchWizard';
import {
  LoadingState,
  ErrorState,
  EmptySearch,
  EmptyState,
  Card,
  useConfirmDialog,
} from '@/components/ui';
import { arSparat } from '@/data/ansokningsstatus';
import { MotionList } from '@/components/ui/MotionList';
import { InterviewPrepPanel, CommutePlannerPanel } from '@/components/ai';
import { cn } from '@/lib/utils';
import { kortDatum } from '@/lib/datumsprak';
import { CreateApplicationModal } from '@/components/workflow';

// Import tab components
import { AlertsTab } from '@/components/jobs/AlertsTab';
import { MatchningTab } from '@/components/jobs/MatchningTab';
import { DailyJobTab } from '@/components/jobs/DailyJobTab';
import { AnnonsForklaring } from '@/components/jobs/AnnonsForklaring';
import { AnnonsMatchning } from '@/components/jobs/AnnonsMatchning';
import { SlumpjobbetTab } from '@/components/jobs/SlumpjobbetTab';

// Tab definitions with i18n keys
// Note: CRM, Culture, and Applications tabs moved to dedicated /applications page
const jobSearchTabDefs = [
  { id: 'search', labelKey: 'jobSearch.tabs.search', path: '/job-search', icon: Search },
  { id: 'daily', labelKey: 'jobSearch.tabs.daily', path: '/job-search/daily', icon: Star },
  { id: 'slumpjobbet', labelKey: 'jobSearch.tabs.slumpjobbet', path: '/job-search/slumpjobbet', icon: Sparkles },
  { id: 'saved', labelKey: 'jobSearch.tabs.saved', path: '/job-search/saved', icon: Bookmark },
  { id: 'alerts', labelKey: 'jobSearch.tabs.alerts', path: '/job-search/alerts', icon: Bell },
  { id: 'matches', labelKey: 'jobSearch.tabs.matches', path: '/job-search/matches', icon: Sparkles },
];

interface OccupationFilterItem {
  conceptId: string;
  label: string;
}

interface SearchFilters {
  query: string;
  municipality: string;
  region: string;
  employmentType: string;
  publishedWithin: 'today' | 'week' | 'month' | 'all';
  occupations: OccupationFilterItem[];
}

const defaultFilters: SearchFilters = {
  query: '',
  municipality: '',
  region: '',
  employmentType: '',
  publishedWithin: 'all',
  occupations: [],
};

// Länslistan delas via data/afRegions (tidigare en lokal 19-läns-kopia
// som saknade Södermanland och Gotland).
const REGIONS = AF_REGIONS;

const JOBS_PER_PAGE = 20;

/** Nollresultat-hjälp: ett förslag om att släppa ett specifikt filter. */
interface FilterRelaxation {
  key: string;
  label: string;
  count: number;
  capped: boolean;
  patch: Partial<SearchFilters>;
}

// Platsbanken kan returnera samma annons-id flera gånger (överlappande
// yrkesmatchningar / pagineringsglapp). Dubbletter ger React-key-krockar och
// dubbla kort — dedupera på id, behåll första förekomsten.
function dedupeJobsById(jobs: PlatsbankenJob[]): PlatsbankenJob[] {
  const seen = new Set<string>();
  return jobs.filter((job) => {
    if (seen.has(job.id)) return false;
    seen.add(job.id);
    return true;
  });
}

// Main Search Tab Component
function SearchTab() {
  const { t, i18n } = useTranslation();
  const [jobs, setJobs] = useState<PlatsbankenJob[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [totalJobs, setTotalJobs] = useState(0);
  // Filter persisteras i Supabase (user_preferences.job_search_filters) för cross-device-sync
  const [filters, setFilters, filtersLoaded] = useJobSearchFilters(defaultFilters);
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedJob, setSelectedJob] = useState<PlatsbankenJob | null>(null);
  // Kollapsad som default på mobil — expanderad panel trycker resultaten
  // ~2 skärmhöjder ner. Sammanfattningsraden i panelhuvudet visar ändå
  // aktiv sökning/filter, så inget göms.
  const [isSearchExpanded, setIsSearchExpanded] = useState(
    () => typeof window === 'undefined' || window.matchMedia('(min-width: 640px)').matches
  );
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  // Infinite scroll: hämta första 20, ladda 20 till när användaren scrollar nära slutet
  const [hasMore, setHasMore] = useState(true);
  /*
   * Länsfiltret körs lokalt på AF:s svar, så antalet jobb vi visar är mindre än
   * antalet vi hämtat. Nästa sidas `offset` måste räknas på det HÄMTADE talet —
   * annars hoppar sidladdningen tillbaka och hämtar samma jobb igen. Och när
   * filtreringen skett går AF:s totalsumma inte att använda som nämnare.
   * (2026-08-18)
   */
  const hamtadeRef = useRef(0);
  const [okantTotal, setOkantTotal] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const [isListening, setIsListening] = useState(false);

  // Saved jobs hook (savedJobs läses inte direkt — bara via isSaved/refresh)
  const { saveJob, removeJob, isSaved, refresh: refreshSavedJobs } = useSavedJobs()

  // SV10: knappen byter bara eget namn. Ett skärmläsarmeddelande i en region som alltid
  // finns i DOM:en bekräftar resultatet även om fokus hunnit flytta sig.
  const [sparStatus, setSparStatus] = useState('')
  const vaxlaSparat = useCallback(async (job: PlatsbankenJob) => {
    const varSparat = isSaved(job.id)
    const ok = varSparat ? await removeJob(job.id) : await saveJob(job)
    const titel = job.headline
    if (ok === false) {
      setSparStatus(varSparat
        ? t('jobSearch.statusRemoveFailed', 'Det gick inte att ta bort jobbet. Försök igen.')
        : t('jobSearch.statusSaveFailed', 'Det gick inte att spara jobbet. Försök igen.'))
    } else {
      setSparStatus(varSparat
        ? t('jobSearch.statusRemoved', 'Jobbet är borttaget från sparade jobb: {{title}}', { title: titel })
        : t('jobSearch.statusSaved', 'Jobbet är sparat: {{title}}', { title: titel }))
    }
  }, [isSaved, removeJob, saveJob, t])

  // Create Application Modal state
  const [applicationModalJob, setApplicationModalJob] = useState<PlatsbankenJob | null>(null)

  // AI panel state
  const [showInterviewPrep, setShowInterviewPrep] = useState(false)

  // Focus trap for job detail modal
  const jobModalRef = useFocusTrap<HTMLDivElement>(!!selectedJob, {
    onEscape: () => setSelectedJob(null),
    restoreFocus: true,
  })
  const [showCommutePlanner, setShowCommutePlanner] = useState(false)

  // Deep-link: /job-search?q=…&region=…&municipality=…&employmentType=…
  // (används av Bevakningars "Sök nu"). Appliceras EFTER att persisterade
  // filter laddats från Supabase så URL:en vinner — annars klobbras den av
  // den asynkrona filterladdningen. Rensas sedan från adressraden.
  useEffect(() => {
    if (!filtersLoaded) return;
    const q = searchParams.get('q');
    const region = searchParams.get('region');
    const municipality = searchParams.get('municipality');
    const employmentType = searchParams.get('employmentType');
    if (q === null && region === null && municipality === null && employmentType === null) return;
    setFilters({
      ...defaultFilters,
      query: q ?? '',
      region: region ?? '',
      municipality: municipality ?? '',
      employmentType: employmentType ?? '',
    });
    setSearchParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtersLoaded]);

  // Hämta autocomplete-förslag (med debounce för att minska API-anrop)
  useEffect(() => {
    if (filters.query.length < 2) {
      setSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const results = await getAutocomplete(filters.query);
        setSuggestions(results);
      } catch (err) {
        console.error('Autocomplete error:', err);
        setSuggestions([]);
      }
    }, 200); // 200ms debounce

    return () => clearTimeout(timer);
  }, [filters.query]);

  const performSearch = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const result = await searchJobs({
        query: filters.query,
        municipality: filters.municipality,
        region: filters.region,
        employmentType: filters.employmentType,
        publishedWithin: filters.publishedWithin,
        occupationConceptIds: filters.occupations.map((o) => o.conceptId),
        limit: JOBS_PER_PAGE,
        offset: 0,
        sort: 'pubdate-desc',
      });

      setJobs(dedupeJobsById(result.hits));
      // RT6: att en sökning gjordes, aldrig vad som söktes.
      if (filters.query || filters.region || filters.municipality || filters.occupations.length) void loggaSteg('job_search');
      setTotalJobs(result.total.value);
      setOkantTotal(!!result.filtreratLokalt);
      hamtadeRef.current = result.rawCount ?? result.hits.length;
      setHasMore((result.rawCount ?? result.hits.length) >= JOBS_PER_PAGE);
    } catch (err) {
      console.error('Search error:', err);
      setError(t('jobSearch.couldNotSearch'));
    } finally {
      setLoading(false);
    }
  }, [filters, t]);

  // Sök när filter ändras (med debounce)
  useEffect(() => {
    const timer = setTimeout(() => {
      performSearch();
    }, 300);
    return () => clearTimeout(timer);
  }, [filters, performSearch]);

  // Hämtar nästa 20 jobb och lägger till i listan. Triggas av sentinel-
  // IntersectionObservern när slutet av listan kommer in i viewporten.
  const loadMoreJobs = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const result = await searchJobs({
        query: filters.query,
        municipality: filters.municipality,
        region: filters.region,
        employmentType: filters.employmentType,
        publishedWithin: filters.publishedWithin,
        occupationConceptIds: filters.occupations.map((o) => o.conceptId),
        limit: JOBS_PER_PAGE,
        offset: hamtadeRef.current,
        sort: 'pubdate-desc',
      });
      setJobs(prev => dedupeJobsById([...prev, ...result.hits]));
      hamtadeRef.current += result.rawCount ?? result.hits.length;
      setHasMore((result.rawCount ?? result.hits.length) >= JOBS_PER_PAGE);
    } catch (err) {
      console.error('Load more error:', err);
      // Tysta inläsningsfel — användaren kan scrolla igen för retry
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, hasMore, filters]);

  // IntersectionObserver — auto-laddar nästa batch när sentinel:en blir synlig
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore || loading) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) loadMoreJobs();
      },
      { rootMargin: '200px' } // börja ladda 200 px innan sentinel når viewporten
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loading, loadMoreJobs]);

  /*
   * getJobDetails returnerar `null` när AF inte svarar. Tidigare hände då
   * ingenting alls vid klicket — deltagaren kunde inte skilja ett avbrott från
   * en död knapp. Nu visas ett meddelande vid just det jobbet, med en väg
   * vidare till annonsen hos Platsbanken. (Städpasset 2026-09-24)
   */
  const [detaljFelId, setDetaljFelId] = useState<string | null>(null);
  const handleJobClick = async (jobId: string) => {
    setDetaljFelId(null);
    let job: PlatsbankenJob | null = null;
    try {
      job = await getJobDetails(jobId);
    } catch {
      job = null;
    }
    if (job) {
      setSelectedJob(job);
    } else {
      setDetaljFelId(jobId);
    }
  };

  /*
   * AT2 (2026-09-24): spara sökningen som bevakning. Bevakningen har kolumner
   * för sökord, län och kommun (job_alerts.query/region/municipality) — inte
   * för yrken. Det som inte följer med sägs rakt ut i stället för att tyst
   * försvinna.
   */
  const { alerts, createAlert } = useJobAlerts();
  const [bevakningLage, setBevakningLage] = useState<'idle' | 'sparar' | 'sparad' | 'fel'>('idle');
  const bevakningQuery = filters.query.trim();
  const kanSparaBevakning = !!(bevakningQuery || filters.region || filters.municipality);
  const redanBevakad = alerts.some(
    (a) =>
      (a.query ?? '').trim().toLowerCase() === bevakningQuery.toLowerCase() &&
      (a.region ?? '') === filters.region &&
      (a.municipality ?? '') === filters.municipality,
  );
  const ejMedIBevakning =
    filters.occupations.length > 0 || !!filters.employmentType || filters.publishedWithin !== 'all';

  useEffect(() => {
    setBevakningLage('idle');
  }, [filters.query, filters.region, filters.municipality]);

  const sparaSomBevakning = async () => {
    if (!kanSparaBevakning || bevakningLage === 'sparar') return;
    setBevakningLage('sparar');
    const lanNamn = filters.region ? REGIONS.find((r) => r.code === filters.region)?.name || filters.region : '';
    const namn = [bevakningQuery, filters.municipality, lanNamn].filter(Boolean).join(' · ').slice(0, 100);
    try {
      await createAlert({
        name: namn,
        query: bevakningQuery || undefined,
        region: filters.region || undefined,
        municipality: filters.municipality || undefined,
      });
      setBevakningLage('sparad');
    } catch {
      setBevakningLage('fel');
    }
  };

  // Voice search
  const startVoiceSearch = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.lang = i18n.language === 'en' ? 'en-US' : 'sv-SE';
    recognition.interimResults = false;

    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);
    recognition.onresult = (event: SpeechRecognitionEvent) => {
      const transcript = event.results[0][0].transcript;
      setFilters({ ...filters, query: transcript });
    };

    recognition.start();
  };

  const hasActiveFilters = filters.municipality || filters.region || filters.employmentType || filters.publishedWithin !== 'all' || filters.occupations.length > 0;

  // Antal aktiva filterDIMENSIONER (sökord räknas, yrken som en) — styr när
  // nollresultat-hjälpen provsöker. Med bara en dimension är "kontrollera
  // stavningen"-rådet rätt; med två+ är det oftast kombinationen som stoppar.
  const activeDimensionCount =
    (filters.query ? 1 : 0) +
    (filters.municipality ? 1 : 0) +
    (filters.region ? 1 : 0) +
    (filters.employmentType ? 1 : 0) +
    (filters.publishedWithin !== 'all' ? 1 : 0) +
    (filters.occupations.length > 0 ? 1 : 0);

  // Nollresultat-hjälp: när kombinationen ger 0 träffar provsöker vi med ett
  // filter borttaget i taget och visar vilka som öppnar upp träffar. Räknar
  // faktiska (lokalfiltrerade) träffar — AF:s totalsiffra är inte pålitlig
  // när regionfiltret (som filtreras lokalt) är aktivt.
  const [relaxations, setRelaxations] = useState<FilterRelaxation[]>([]);
  const [probing, setProbing] = useState(false);

  useEffect(() => {
    if (loading || error || jobs.length > 0 || activeDimensionCount < 2) {
      setRelaxations([]);
      setProbing(false);
      return;
    }

    const candidates: Array<{ key: string; label: string; patch: Partial<SearchFilters> }> = [];
    if (filters.query) candidates.push({ key: 'query', label: t('jobSearch.zeroResults.searchTerm', { term: filters.query }), patch: { query: '' } });
    if (filters.occupations.length > 0) candidates.push({ key: 'occupations', label: t('jobSearch.zeroResults.occupations'), patch: { occupations: [] } });
    if (filters.municipality) candidates.push({ key: 'municipality', label: filters.municipality, patch: { municipality: '' } });
    if (filters.region) candidates.push({ key: 'region', label: REGIONS.find((r) => r.code === filters.region)?.name || filters.region, patch: { region: '' } });
    if (filters.employmentType) candidates.push({ key: 'employmentType', label: filters.employmentType, patch: { employmentType: '' } });
    if (filters.publishedWithin !== 'all') {
      const publishedLabel = filters.publishedWithin === 'today' ? t('jobSearch.today') : filters.publishedWithin === 'week' ? t('jobSearch.lastWeek') : t('jobSearch.lastMonth');
      candidates.push({ key: 'published', label: `”${publishedLabel}”`, patch: { publishedWithin: 'all' } });
    }

    let cancelled = false;
    setProbing(true);
    (async () => {
      const results = await Promise.all(
        candidates.map(async (c) => {
          try {
            const probe = { ...filters, ...c.patch };
            const r = await searchJobs({
              query: probe.query,
              municipality: probe.municipality,
              region: probe.region,
              employmentType: probe.employmentType,
              publishedWithin: probe.publishedWithin,
              occupationConceptIds: probe.occupations.map((o) => o.conceptId),
              limit: JOBS_PER_PAGE,
              offset: 0,
              sort: 'pubdate-desc',
            });
            const hits = dedupeJobsById(r.hits || []);
            return { ...c, count: hits.length, capped: hits.length >= JOBS_PER_PAGE };
          } catch {
            return { ...c, count: 0, capped: false };
          }
        })
      );
      if (!cancelled) {
        setRelaxations(results.filter((r) => r.count > 0).sort((a, b) => b.count - a.count));
        setProbing(false);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobs, loading, error, filters, activeDimensionCount]);

  // Filter count for badge
  const activeFilterCount = [
    filters.municipality,
    filters.region,
    filters.employmentType,
    filters.publishedWithin !== 'all' ? '1' : '',
    ...filters.occupations.map(() => '1'),
  ].filter(Boolean).length;

  // Profilens önskade yrken — för "Hämta från profil"-knappen
  const profilePreferences = useProfileStore((s) => s.preferences);
  const profileOccupations = useMemo(() => {
    const list = profilePreferences?.desired_jobs ?? [];
    return [...list]
      .filter((j) => j.conceptId)
      .sort((a, b) => a.priority - b.priority);
  }, [profilePreferences?.desired_jobs]);

  const hasProfileOccupations = profileOccupations.length > 0;

  const addOccupationFilter = useCallback(
    (sel: OccupationSelection) => {
      if (filters.occupations.some((o) => o.conceptId === sel.conceptId)) return;
      if (filters.occupations.length >= 10) return;
      setFilters({
        ...filters,
        occupations: [...filters.occupations, { conceptId: sel.conceptId, label: sel.label }],
      });
    },
    [filters, setFilters],
  );

  const removeOccupationFilter = useCallback(
    (conceptId: string) => {
      setFilters({
        ...filters,
        occupations: filters.occupations.filter((o) => o.conceptId !== conceptId),
      });
    },
    [filters, setFilters],
  );

  const importFromProfile = useCallback(() => {
    const existing = new Set(filters.occupations.map((o) => o.conceptId));
    const additions = profileOccupations
      .filter((j) => j.conceptId && !existing.has(j.conceptId))
      .map((j) => ({ conceptId: j.conceptId!, label: j.label }))
      .slice(0, 10 - filters.occupations.length);
    if (additions.length === 0) return;
    setFilters({
      ...filters,
      occupations: [...filters.occupations, ...additions],
    });
  }, [filters, setFilters, profileOccupations]);

  const bevakningsruta = kanSparaBevakning ? (
    <div className="flex flex-col gap-1 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Bell className="w-4 h-4 text-[var(--c-text)] dark:text-[var(--c-solid)] flex-shrink-0" aria-hidden="true" />
        {bevakningLage === 'sparad' ? (
          <p className="text-sm text-stone-800 dark:text-stone-200" role="status">
            {t('jobSearch.bevakning.sparad', 'Sparad som bevakning.')}{' '}
            <Link to="/job-search/alerts" className="font-medium underline underline-offset-2 text-[var(--c-text)]">
              {t('jobSearch.bevakning.visa', 'Se dina bevakningar')}
            </Link>
          </p>
        ) : redanBevakad ? (
          <p className="text-sm text-stone-700 dark:text-stone-300">
            {t('jobSearch.bevakning.finns', 'Du bevakar redan den här sökningen.')}{' '}
            <Link to="/job-search/alerts" className="font-medium underline underline-offset-2 text-[var(--c-text)]">
              {t('jobSearch.bevakning.visa', 'Se dina bevakningar')}
            </Link>
          </p>
        ) : (
          <button
            type="button"
            onClick={sparaSomBevakning}
            disabled={bevakningLage === 'sparar'}
            className="text-sm font-medium text-[var(--c-text)] underline underline-offset-2 hover:no-underline disabled:opacity-60 min-h-[44px] text-left"
          >
            {bevakningLage === 'sparar'
              ? t('jobSearch.bevakning.sparar', 'Sparar…')
              : t('jobSearch.bevakning.spara', 'Spara den här sökningen som bevakning')}
          </button>
        )}
      </div>
      {bevakningLage === 'fel' && (
        <p role="alert" className="text-sm text-amber-800 dark:text-amber-300">
          {t('jobSearch.bevakning.fel', 'Bevakningen kunde inte sparas. Försök igen om en stund.')}
        </p>
      )}
      {ejMedIBevakning && bevakningLage !== 'sparad' && !redanBevakad && (
        <p className="text-xs text-stone-600 dark:text-stone-400">
          {t('jobSearch.bevakning.foljerInteMed', 'Bevakningen sparar sökord, län och kommun. Yrken, anställningsform och datumfilter följer inte med.')}
        </p>
      )}
    </div>
  ) : null;

  return (
    <div className="space-y-4">
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{sparStatus}</p>
      {/* Collapsible Search & Filter Section */}
      <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 overflow-hidden shadow-sm">
        {/* Header - Always visible, clickable to toggle */}
        <button
          onClick={() => setIsSearchExpanded(!isSearchExpanded)}
          aria-expanded={isSearchExpanded}
          className="w-full flex items-center justify-between p-4 hover:bg-stone-50 dark:hover:bg-stone-700/50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-[var(--c-solid)] rounded-xl flex items-center justify-center">
              <Filter className="w-5 h-5 text-white" />
            </div>
            <div className="text-left">
              <h2 className="font-semibold text-stone-900 dark:text-stone-100">{t('jobSearch.searchAndFilter')}</h2>
              {/* "Klicka för att söka jobb" är borttaget (designpass 2026-10-09):
                  raden visar bara något när det finns en sökning att visa. */}
              {(filters.query || activeFilterCount > 0) && (
                <p className="text-sm text-stone-700 dark:text-stone-400">
                  {`${filters.query ? `"${filters.query}"` : ''} ${activeFilterCount > 0 ? `• ${t('jobSearch.filtersActive', { count: activeFilterCount })}` : ''}`}
                </p>
              )}
            </div>
          </div>
          <ChevronDown className={`w-5 h-5 text-stone-600 dark:text-stone-400 transition-transform duration-200 ${isSearchExpanded ? 'rotate-180' : ''}`} />
        </button>

        {/* Expandable Content */}
        {isSearchExpanded && (
          <div className="px-4 pb-4 border-t border-stone-100 dark:border-stone-700 space-y-4">
            {/* Search Input */}
            {/* KC18: förslagen täcker filtren — Escape stänger dem, och de stängs
                när tangentbordsfokus går vidare. */}
            <div
              className="pt-4 relative"
              onKeyDown={(e) => {
                if (e.key !== 'Escape' || !showSuggestions) return
                e.preventDefault()
                // Fokus först: fältets onFocus öppnar listan, stängningen sist vinner.
                document.getElementById('job-search-input')?.focus()
                setShowSuggestions(false)
              }}
              onBlur={(e) => {
                if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) setShowSuggestions(false)
              }}
            >
              <label htmlFor="job-search-input" className="sr-only">
                {t('jobSearch.whatDoYouWantToWork')}
              </label>
              <Search className="absolute left-3 top-1/2 mt-2 -translate-y-1/2 text-stone-600 dark:text-stone-400" size={20} aria-hidden="true" />
              <input
                id="job-search-input"
                data-nasta-steg="jobbsok-sok"
                type="text"
                placeholder={t('jobSearch.whatDoYouWantToWork')}
                value={filters.query}
                onChange={(e) => {
                  setFilters({ ...filters, query: e.target.value });
                  setShowSuggestions(true);
                }}
                onFocus={() => setShowSuggestions(true)}
                className="w-full pl-10 pr-12 py-3 border border-stone-200 dark:border-stone-600 rounded-xl focus:outline-none focus:ring-2 focus:ring-[var(--c-solid)] dark:focus:ring-[var(--c-solid)] bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100"
                role="combobox"
                aria-expanded={showSuggestions && suggestions.length > 0}
                aria-controls="job-search-suggestions"
                aria-autocomplete="list"
              />
              {/* Voice search button */}
              {(window.SpeechRecognition || window.webkitSpeechRecognition) && (
                <button
                  type="button"
                  onClick={startVoiceSearch}
                  className={cn(
                    "absolute right-3 top-1/2 mt-2 -translate-y-1/2 p-1.5 rounded-lg transition-colors",
                    isListening
                      ? "bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 animate-pulse"
                      : "hover:bg-stone-100 dark:hover:bg-stone-600 text-stone-500 dark:text-stone-400"
                  )}
                  aria-label={isListening ? t('jobSearch.listening') : t('jobSearch.voiceSearch')}
                  aria-describedby="jobbsok-mikrofon-info"
                >
                  <Mic size={18} />
                </button>
              )}

              {/* Autocomplete */}
              {showSuggestions && suggestions.length > 0 && (
                <div
                  id="job-search-suggestions"
                  role="listbox"
                  aria-label={t('jobSearch.suggestions')}
                  className="absolute z-20 w-full mt-1 bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl shadow-lg"
                >
                  {suggestions.map((suggestion, idx) => (
                    <button
                      key={idx}
                      role="option"
                      aria-selected={false}
                      onClick={() => {
                        setFilters({ ...filters, query: suggestion });
                        setShowSuggestions(false);
                      }}
                      className="w-full text-left px-4 py-3 hover:bg-[var(--c-bg)] dark:hover:bg-[var(--c-bg)]/30 first:rounded-t-xl last:rounded-b-xl border-b border-stone-100 dark:border-stone-700 last:border-0 text-stone-900 dark:text-stone-100"
                    >
                      <Search size={16} className="inline mr-2 text-stone-600 dark:text-stone-400" aria-hidden="true" />
                      {suggestion}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {(window.SpeechRecognition || window.webkitSpeechRecognition) && (
              <MikrofonUpplysning id="jobbsok-mikrofon-info" className="!mt-2" />
            )}

            {/* Location Filters */}
            <fieldset>
              <legend className="text-xs font-semibold text-stone-700 dark:text-stone-300 uppercase tracking-wide mb-2 flex items-center gap-1">
                <MapPin className="w-3 h-3" aria-hidden="true" />
                {t('jobSearch.location')}
              </legend>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="filter-municipality" className="sr-only">{t('jobSearch.municipality')}</label>
                  <select
                    id="filter-municipality"
                    value={filters.municipality}
                    onChange={(e) => setFilters({ ...filters, municipality: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-200 dark:border-stone-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--c-solid)] dark:focus:ring-[var(--c-solid)] bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100"
                  >
                    <option value="">{t('jobSearch.allMunicipalities')}</option>
                    {SWEDISH_MUNICIPALITIES.map((m) => (
                      <option key={m.concept_id} value={m.label}>{m.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="filter-region" className="sr-only">{t('jobSearch.region')}</label>
                  <select
                    id="filter-region"
                    value={filters.region}
                    onChange={(e) => setFilters({ ...filters, region: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-200 dark:border-stone-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--c-solid)] dark:focus:ring-[var(--c-solid)] bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100"
                  >
                    <option value="">{t('jobSearch.allRegions')}</option>
                    {REGIONS.map((r) => (
                      <option key={r.code} value={r.code}>{r.name}</option>
                    ))}
                  </select>
                </div>
              </div>
            </fieldset>

            {/* Yrken — strukturerat filter mot AF-taxonomi */}
            <fieldset>
              <div className="flex items-center justify-between mb-2">
                <legend className="text-xs font-semibold text-stone-700 dark:text-stone-300 uppercase tracking-wide flex items-center gap-1">
                  <Briefcase className="w-3 h-3" aria-hidden="true" />
                  {t('jobSearch.occupationsLegend')}
                  {filters.occupations.length > 0 && (
                    <span className="text-stone-500 normal-case font-normal">
                      ({filters.occupations.length}/10)
                    </span>
                  )}
                </legend>
                {hasProfileOccupations && (
                  <button
                    type="button"
                    onClick={importFromProfile}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border border-[var(--c-solid)]/40 bg-[var(--c-bg)] text-[var(--c-text)] hover:bg-[var(--c-accent)]/40"
                  >
                    <Sparkles className="w-3 h-3" aria-hidden="true" />
                    {t('jobSearch.importOccupations', { count: profileOccupations.length })}
                  </button>
                )}
              </div>

              {filters.occupations.length > 0 && (
                <ul className="flex flex-wrap gap-1.5 mb-2">
                  {filters.occupations.map((occ) => (
                    <li
                      key={occ.conceptId}
                      className="inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-full text-xs font-medium bg-[var(--c-bg)] dark:bg-[var(--c-bg)]/40 text-[var(--c-text)] border border-[var(--c-accent)]/60"
                    >
                      {occ.label}
                      <button
                        type="button"
                        onClick={() => removeOccupationFilter(occ.conceptId)}
                        aria-label={t('jobSearch.removeOccupation', { yrke: occ.label })}
                        className="w-4 h-4 flex items-center justify-center rounded-full hover:bg-[var(--c-accent)]/60"
                      >
                        <X className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {filters.occupations.length < 10 && (
                <OccupationPicker
                  onSelect={addOccupationFilter}
                  excludeConceptIds={filters.occupations.map((o) => o.conceptId)}
                  label={t('jobSearch.addOccupation')}
                  placeholder={t('jobSearch.occupationPlaceholder')}
                />
              )}
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                {t('jobSearch.occupationHint')}
              </p>
            </fieldset>

            {/* Job Type Filters */}
            <fieldset>
              <legend className="text-xs font-semibold text-stone-700 dark:text-stone-300 uppercase tracking-wide mb-2 flex items-center gap-1">
                <Briefcase className="w-3 h-3" aria-hidden="true" />
                {t('jobSearch.jobType')}
              </legend>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="filter-employment-type" className="sr-only">{t('jobSearch.employmentType')}</label>
                  <select
                    id="filter-employment-type"
                    value={filters.employmentType}
                    onChange={(e) => setFilters({ ...filters, employmentType: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-200 dark:border-stone-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--c-solid)] dark:focus:ring-[var(--c-solid)] bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100"
                  >
                    <option value="">{t('jobSearch.allTypes')}</option>
                    <option value="Heltid">{t('jobSearch.fullTime')}</option>
                    <option value="Deltid">{t('jobSearch.partTime')}</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="filter-published" className="sr-only">{t('jobSearch.publishedWithin')}</label>
                  <select
                    id="filter-published"
                    value={filters.publishedWithin}
                    onChange={(e) => setFilters({ ...filters, publishedWithin: e.target.value as 'today' | 'week' | 'month' | 'all' })}
                    className="w-full px-3 py-2 border border-stone-200 dark:border-stone-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--c-solid)] dark:focus:ring-[var(--c-solid)] bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100"
                  >
                    <option value="all">{t('jobSearch.publishedAnytime')}</option>
                    <option value="today">{t('jobSearch.today')}</option>
                    <option value="week">{t('jobSearch.lastWeek')}</option>
                    <option value="month">{t('jobSearch.lastMonth')}</option>
                  </select>
                </div>
              </div>
            </fieldset>

            {/* Active Filters & Clear */}
            {hasActiveFilters && (
              <div className="flex items-center justify-between pt-3 border-t border-stone-100 dark:border-stone-700">
                <div className="flex flex-wrap gap-2">
                  {filters.municipality && (
                    <span className="inline-flex items-center gap-1 px-3 py-2 bg-[var(--c-accent)]/40 dark:bg-[var(--c-bg)]/40 text-[var(--c-text)] dark:text-[var(--c-text)] rounded-lg text-sm min-h-[44px]">
                      📍 {filters.municipality}
                      <button
                        onClick={() => setFilters({ ...filters, municipality: '' })}
                        aria-label={t('jobSearch.removeFilter', { filter: filters.municipality })}
                        className="ml-1 p-1 hover:text-[var(--c-text)] dark:hover:text-[var(--c-text)] hover:bg-[var(--c-accent)]/60 dark:hover:bg-[var(--c-text)] rounded min-w-[28px] min-h-[28px] flex items-center justify-center"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </span>
                  )}
                  {filters.region && (
                    <span className="inline-flex items-center gap-1 px-3 py-2 bg-[var(--c-accent)]/40 dark:bg-[var(--c-bg)]/40 text-[var(--c-text)] dark:text-[var(--c-text)] rounded-lg text-sm min-h-[44px]">
                      🗺️ {REGIONS.find(r => r.code === filters.region)?.name}
                      <button
                        onClick={() => setFilters({ ...filters, region: '' })}
                        aria-label={t('jobSearch.removeFilter', { filter: REGIONS.find(r => r.code === filters.region)?.name })}
                        className="ml-1 p-1 hover:text-[var(--c-text)] dark:hover:text-[var(--c-text)] hover:bg-[var(--c-accent)]/60 dark:hover:bg-[var(--c-text)] rounded min-w-[28px] min-h-[28px] flex items-center justify-center"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </span>
                  )}
                  {filters.employmentType && (
                    <span className="inline-flex items-center gap-1 px-3 py-2 bg-[var(--c-accent)]/40 dark:bg-[var(--c-bg)]/40 text-[var(--c-text)] dark:text-[var(--c-text)] rounded-lg text-sm min-h-[44px]">
                      💼 {filters.employmentType}
                      <button
                        onClick={() => setFilters({ ...filters, employmentType: '' })}
                        aria-label={t('jobSearch.removeFilter', { filter: filters.employmentType })}
                        className="ml-1 p-1 hover:text-[var(--c-text)] dark:hover:text-[var(--c-text)] hover:bg-[var(--c-accent)]/60 dark:hover:bg-[var(--c-text)] rounded min-w-[28px] min-h-[28px] flex items-center justify-center"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </span>
                  )}
                  {filters.publishedWithin !== 'all' && (() => {
                    /**
                     * Etiketten räknas ut EN gång och används både synligt och i
                     * aria-label.
                     *
                     * Tidigare byggde aria-labeln sin egen nyckel av råvärdet:
                     * `t('jobSearch.' + filters.publishedWithin)`. Bara
                     * `jobSearch.today` finns — för 'week' och 'month' fanns
                     * ingen nyckel, och i18next returnerar då själva nyckeln.
                     * En skärmläsare läste alltså upp "Ta bort filter:
                     * jobSearch.week". Den synliga texten var hela tiden rätt,
                     * så felet syntes bara för den som inte kunde se det.
                     *
                     * `|| 'Ta bort datumfilter'` som stod här föll aldrig
                     * tillbaka: t() returnerar nyckelsträngen, som är sann.
                     */
                    const datumEtikett =
                      filters.publishedWithin === 'today'
                        ? t('jobSearch.today')
                        : filters.publishedWithin === 'week'
                          ? t('jobSearch.lastWeek')
                          : t('jobSearch.lastMonth')
                    return (
                    <span className="inline-flex items-center gap-1 px-3 py-2 bg-[var(--c-accent)]/40 dark:bg-[var(--c-bg)]/40 text-[var(--c-text)] dark:text-[var(--c-text)] rounded-lg text-sm min-h-[44px]">
                      📅 {datumEtikett}
                      <button
                        onClick={() => setFilters({ ...filters, publishedWithin: 'all' })}
                        aria-label={t('jobSearch.removeFilter', { filter: datumEtikett })}
                        className="ml-1 p-1 hover:text-[var(--c-text)] dark:hover:text-[var(--c-text)] hover:bg-[var(--c-accent)]/60 dark:hover:bg-[var(--c-text)] rounded min-w-[28px] min-h-[28px] flex items-center justify-center"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </span>
                    )
                  })()}
                </div>
                <button
                  onClick={() => setFilters(defaultFilters)}
                  className="text-sm text-red-700 hover:text-red-800 dark:text-red-400 dark:hover:text-red-300 font-medium"
                >
                  {t('common.clearAll')}
                </button>
              </div>
            )}
          </div>
        )}
      </div>


      {/* Results */}
      <div>
        {/* SV11: en h2 skiljer resultaten från filtersektionen; annonserna under är h3. */}
        <h2 className="sr-only">{t('jobSearch.resultsHeading', 'Sökresultat')}</h2>
        {loading ? (
          <Card className="p-8 sm:p-12">
            <LoadingState title={t('jobSearch.searchingJobs')} message={t('jobSearch.fetchingFromAF')} />
          </Card>
        ) : error ? (
          <Card className="p-8 sm:p-12">
            <ErrorState title={t('jobSearch.somethingWentWrong')} message={error} onRetry={performSearch} />
          </Card>
        ) : jobs.length > 0 ? (
          <div className="space-y-3 sm:space-y-4">
            {/* Results count - announced to screen readers */}
            <p className="text-sm text-stone-700 dark:text-stone-400" role="status" aria-live="polite" aria-atomic="true">
              {okantTotal
                ? t('jobSearch.showingX', { shown: jobs.length })
                : t('jobSearch.showingXofY', { shown: jobs.length, total: totalJobs })}
            </p>

            {/* AT2: spara sökningen som bevakning. Står direkt ovanför listan i
                stället för under den — listan laddar fler jobb när man scrollar,
                så en knapp efter sista jobbet skulle sällan synas. */}
            {bevakningsruta}

            {jobs.map((job) => (
              /*
               * Kortet var `role="button"` med tre knappar inuti (Spara, Skriv
               * brev, Ansök). Det är axe-regeln `nested-interactive`, allvarlig:
               * en skärmläsare annonserar en knapp vars namn är rubriken, och
               * de tre riktiga knapparna göms i den. `aria-label` på ytterhöljet
               * dolde dessutom ort, anställningsform och datum helt.
               *
               * Nu är kortet ett `<article>`. Musklicket på ytan finns kvar som
               * genväg, men den tangentbords- och skärmläsarbara vägen in i
               * jobbet är rubriken, som är en riktig knapp. (2026-08-18)
               */
              <article
                key={job.id}
                onClick={() => handleJobClick(job.id)}
                className="bg-white dark:bg-stone-800 rounded-xl sm:rounded-2xl border border-stone-200 dark:border-stone-700 p-4 sm:p-5 hover:border-[var(--c-accent)] dark:hover:border-[var(--c-solid)] hover:shadow-[var(--shadow-hover)] transition-[border-color,box-shadow] cursor-pointer focus-within:ring-2 focus-within:ring-[var(--c-solid)] focus-within:ring-offset-2 dark:focus-within:ring-offset-stone-900"
              >
                <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                  <div className="flex-1 min-w-0">
                    <h3 className="text-base sm:text-lg font-semibold text-stone-900 dark:text-stone-100 mb-1">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); handleJobClick(job.id) }}
                        className="text-left line-clamp-2 hover:underline focus:outline-none rounded"
                      >
                        {job.headline}
                      </button>
                    </h3>
                    <p className="text-stone-600 dark:text-stone-400 text-sm font-medium flex items-center gap-2">
                      <Building2 size={16} className="text-stone-600 dark:text-stone-400 flex-shrink-0" />
                      <span className="truncate">{job.employer?.name || t('common.employerNotSpecified')}</span>
                    </p>

                    <div className="flex flex-wrap items-center gap-2 mt-2 text-xs sm:text-sm text-stone-700 dark:text-stone-400">
                      <span className="flex items-center gap-1">
                        <MapPin size={14} />
                        <span className="truncate max-w-[150px] sm:max-w-none">
                          {job.workplace_address?.municipality || job.workplace_address?.city || t('common.locationNotSpecified')}
                        </span>
                      </span>
                      {job.employment_type?.label && (
                        <span className="px-2 py-0.5 bg-stone-100 dark:bg-stone-700 rounded text-stone-600 dark:text-stone-300">
                          {job.employment_type.label}
                        </span>
                      )}
                      <span className="text-stone-600 dark:text-stone-400">
                        {kortDatum(job.publication_date, i18n.language)}
                      </span>
                    </div>

                    {/* Saknades beskrivningen renderades bara "..." — tre
                        punkter utan text. Nu utelämnas stycket, och punkterna
                        sätts bara dit när texten faktiskt är avklippt. */}
                    {job.description?.text?.trim() && (
                      <p className="text-stone-600 dark:text-stone-400 mt-3 line-clamp-2 text-sm max-sm:hidden">
                        {job.description.text.slice(0, 200)}
                        {job.description.text.length > 200 ? '…' : ''}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 mt-3">
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          void vaxlaSparat(job)
                        }}
                        className={cn(
                          "flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded-lg text-sm font-medium transition-colors",
                          isSaved(job.id)
                            ? "bg-rose-50 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/50"
                            : "bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-600"
                        )}
                      >
                        <Heart size={16} className={isSaved(job.id) ? "fill-current" : ""} />
                        {isSaved(job.id) ? t('jobSearch.saved') : t('jobSearch.save')}
                      </button>

                      <Link
                        to={buildCoverLetterUrl(job)}
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded-lg text-sm font-medium bg-[var(--c-bg)] dark:bg-[var(--c-bg)]/40 text-[var(--c-text)] dark:text-[var(--c-text)] hover:bg-[var(--c-accent)]/40 dark:hover:bg-[var(--c-bg)]/50 transition-colors"
                      >
                        <FileText size={16} />
                        {t('jobSearch.writeLetter')}
                      </Link>

                      <Link
                        to={buildCvAdaptUrl(job)}
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded-lg text-sm font-medium bg-[var(--c-bg)] dark:bg-[var(--c-bg)]/40 text-[var(--c-text)] dark:text-[var(--c-text)] hover:bg-[var(--c-accent)]/40 dark:hover:bg-[var(--c-bg)]/50 transition-colors"
                      >
                        <FileText size={16} />
                        {t('jobSearch.adaptCv')}
                      </Link>

                      <AnnonsForklaring
                        annons={{ id: job.id, titel: job.headline, foretag: job.employer?.name, text: job.description?.text ?? '' }}
                      />

                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          setApplicationModalJob(job)
                        }}
                        className="flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded-lg text-sm font-medium bg-[var(--c-solid)] dark:bg-[var(--c-solid)] text-[var(--c-on-solid)] hover:brightness-110 dark:hover:bg-[var(--c-solid)] transition-colors"
                      >
                        <Send size={16} />
                        {t('jobSearch.apply')}
                      </button>
                    </div>

                    {detaljFelId === job.id && (
                      <div
                        role="alert"
                        onClick={(e) => e.stopPropagation()}
                        className="mt-3 flex items-start justify-between gap-3 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 px-3 py-2 text-sm text-amber-900 dark:text-amber-200"
                      >
                        <p>
                          {t('jobSearch.detaljFel.text', 'Annonsen kunde inte öppnas just nu. Försök igen om en stund.')}{' '}
                          <a
                            href={`https://arbetsformedlingen.se/platsbanken/annonser/${encodeURIComponent(job.id)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium underline underline-offset-2"
                          >
                            {t('jobSearch.detaljFel.platsbanken', 'Öppna annonsen på Platsbanken')}
                          </a>
                        </p>
                        <button
                          type="button"
                          onClick={() => setDetaljFelId(null)}
                          aria-label={t('jobSearch.detaljFel.stang', 'Stäng meddelandet')}
                          className="p-1 rounded hover:bg-amber-100 dark:hover:bg-amber-900/40 min-w-[28px] min-h-[28px] flex items-center justify-center"
                        >
                          <X className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            ))}

            {/* Infinite scroll sentinel — IntersectionObserver triggar loadMoreJobs() */}
            <div ref={sentinelRef} className="h-px" aria-hidden="true" />

            {loadingMore && (
              <div className="py-4 flex items-center justify-center text-sm text-stone-500 dark:text-stone-400" role="status" aria-live="polite">
                <span className="inline-block w-4 h-4 mr-2 rounded-full border-2 border-stone-300 border-t-[var(--c-solid)] animate-spin" aria-hidden="true" />
                {t('jobSearch.loadingMore', 'Laddar fler jobb…')}
              </div>
            )}

            {!hasMore && jobs.length > 0 && (
              <p className="py-4 text-center text-sm text-stone-500 dark:text-stone-400">
                {t('jobSearch.endOfList', 'Inga fler jobb att visa')}
              </p>
            )}
          </div>
        ) : activeDimensionCount >= 2 ? (
          /* Nollresultat med flera filter: det är oftast kombinationen som
             stoppar — visa vilka filter som öppnar upp träffar, i stället för
             att skylla på stavningen. */
          <div className="space-y-3">
          {bevakningsruta}
          <Card className="p-8 sm:p-12">
            <div className="text-center max-w-md mx-auto">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-stone-100 dark:bg-stone-700 flex items-center justify-center">
                <Filter className="w-7 h-7 text-stone-500 dark:text-stone-400" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-semibold text-stone-900 dark:text-stone-100 mb-1">
                {t('jobSearch.zeroResults.title')}
              </h3>
              <p className="text-sm text-stone-600 dark:text-stone-400">
                {t('jobSearch.zeroResults.hint')}
              </p>

              {relaxations.length > 0 && (
                <div className="mt-5 flex flex-col gap-2">
                  {relaxations.map((r) => (
                    <button
                      key={r.key}
                      onClick={() => setFilters({ ...filters, ...r.patch })}
                      className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-stone-200 dark:border-stone-600 bg-white dark:bg-stone-800 hover:border-[var(--c-accent)] dark:hover:border-[var(--c-solid)] hover:bg-[var(--c-bg)]/40 transition-colors text-left min-h-[48px]"
                    >
                      <span className="text-sm font-medium text-stone-800 dark:text-stone-200">
                        {t('jobSearch.zeroResults.without', { filter: r.label })}
                      </span>
                      <span className="text-sm font-semibold text-[var(--c-text)] dark:text-[var(--c-solid)] whitespace-nowrap">
                        {r.capped
                          ? t('jobSearch.zeroResults.jobCountPlus', { count: r.count })
                          : t('jobSearch.zeroResults.jobCount', { count: r.count })}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {probing && relaxations.length === 0 && (
                <p className="mt-4 text-sm text-stone-500 dark:text-stone-400" role="status" aria-live="polite">
                  <span className="inline-block w-3.5 h-3.5 mr-2 rounded-full border-2 border-stone-300 border-t-[var(--c-solid)] animate-spin align-middle" aria-hidden="true" />
                  {t('jobSearch.zeroResults.checking')}
                </p>
              )}

              <button
                onClick={() => setFilters(defaultFilters)}
                className="mt-5 text-sm text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200 underline underline-offset-2"
              >
                {t('common.clearAll')}
              </button>
            </div>
          </Card>
          </div>
        ) : (
          <div className="space-y-3">
          {bevakningsruta}
          <Card className="p-8 sm:p-12">
            <EmptySearch
              query={filters.query}
              onClear={() => setFilters(defaultFilters)}
              suggestions={!filters.query && !hasActiveFilters ? ['Programmerare', 'Sjuksköterska', 'Lärare', 'Projektledare'] : undefined}
            />
          </Card>
          </div>
        )}
      </div>

      {/* Job Detail Modal */}
      {selectedJob && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/50"
          role="presentation"
          onClick={(e) => e.target === e.currentTarget && setSelectedJob(null)}
        >
          <div
            ref={jobModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="job-modal-title"
            className="bg-white dark:bg-stone-800 rounded-t-2xl sm:rounded-2xl w-full sm:max-w-2xl max-h-[95vh] sm:max-h-[90vh] overflow-y-auto"
          >
            <div className="sticky top-0 bg-white dark:bg-stone-800 border-b border-stone-100 dark:border-stone-700 p-3 sm:p-4 flex items-center justify-between">
              <h2 id="job-modal-title" className="text-base sm:text-lg font-semibold text-stone-900 dark:text-stone-100 pr-8 line-clamp-1">{selectedJob.headline}</h2>
              <button
                onClick={() => setSelectedJob(null)}
                aria-label={t('common.close')}
                className="p-2 hover:bg-stone-100 dark:hover:bg-stone-700 rounded-full transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
              >
                <X size={24} className="text-stone-700 dark:text-stone-300" aria-hidden="true" />
              </button>
            </div>
            <div className="p-4 sm:p-6">
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-stone-600 dark:text-stone-400">
                  <Building2 size={20} className="text-stone-600 dark:text-stone-400" />
                  <span className="font-medium">{selectedJob.employer?.name}</span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {selectedJob.workplace_address?.municipality && (
                    <span className="px-3 py-1 bg-stone-100 dark:bg-stone-700 rounded-full text-sm text-stone-600 dark:text-stone-300">
                      📍 {selectedJob.workplace_address.municipality}
                    </span>
                  )}
                  {selectedJob.employment_type?.label && (
                    <span className="px-3 py-1 bg-[var(--c-accent)]/40 dark:bg-[var(--c-bg)]/40 rounded-full text-sm text-[var(--c-text)] dark:text-[var(--c-text)]">
                      💼 {selectedJob.employment_type.label}
                    </span>
                  )}
                </div>

                <div className="prose prose-slate dark:prose-invert max-w-none">
                  <div
                    className="text-stone-700 dark:text-stone-300 leading-relaxed"
                    dangerouslySetInnerHTML={{ __html: sanitizeHTMLWithLineBreaks(selectedJob.description?.text) }}
                  />
                </div>

                {/* AI Feature Buttons */}
                <div className="flex gap-2 pt-4 border-t border-stone-100 dark:border-stone-700">
                  <button
                    onClick={() => setShowInterviewPrep(!showInterviewPrep)}
                    className={cn(
                      "flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium transition-colors",
                      showInterviewPrep
                        ? "bg-[var(--c-accent)]/40 dark:bg-[var(--c-bg)]/40 text-[var(--c-text)] dark:text-[var(--c-text)] border border-[var(--c-accent)]/60 dark:border-[var(--c-accent)]/50"
                        : "bg-[var(--c-bg)] dark:bg-[var(--c-bg)]/30 text-[var(--c-text)] dark:text-[var(--c-text)] hover:bg-[var(--c-accent)]/40 dark:hover:bg-[var(--c-bg)]/40"
                    )}
                  >
                    <MessageSquare size={16} />
                    {t('jobSearch.interviewPrep', 'Intervjuförberedelse')}
                  </button>
                  <button
                    onClick={() => setShowCommutePlanner(!showCommutePlanner)}
                    className={cn(
                      "flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium transition-colors",
                      showCommutePlanner
                        ? "bg-[var(--c-accent)]/40 dark:bg-[var(--c-bg)]/40 text-[var(--c-text)] dark:text-[var(--c-text)] border border-[var(--c-accent)]/60 dark:border-[var(--c-accent)]/50"
                        : "bg-[var(--c-bg)] dark:bg-[var(--c-bg)]/30 text-[var(--c-text)] dark:text-[var(--c-text)] hover:bg-[var(--c-accent)]/40 dark:hover:bg-[var(--c-bg)]/40"
                    )}
                  >
                    <Train size={16} />
                    {t('jobSearch.commuteInfo', 'Pendlingsinfo')}
                  </button>
                </div>

                {/* Interview Prep Panel */}
                {showInterviewPrep && (
                  <InterviewPrepPanel
                    companyName={selectedJob.employer?.name || ''}
                    jobTitle={selectedJob.headline}
                    jobDescription={selectedJob.description?.text?.substring(0, 2000)}
                  />
                )}

                {/* Commute Planner Panel */}
                {showCommutePlanner && (
                  <CommutePlannerPanel
                    workAddress={selectedJob.workplace_address?.street_address
                      ? `${selectedJob.workplace_address.street_address}, ${selectedJob.workplace_address.municipality || ''}`
                      : selectedJob.workplace_address?.municipality || ''}
                    workCompanyName={selectedJob.employer?.name}
                  />
                )}

                <div className="space-y-2 sm:space-y-3 pt-4 border-t border-stone-100 dark:border-stone-700">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
                    <button
                      onClick={() => { void vaxlaSparat(selectedJob) }}
                      className={cn(
                        "flex items-center justify-center gap-2 py-3 rounded-xl font-medium transition-colors min-h-[48px]",
                        isSaved(selectedJob.id)
                          ? "bg-rose-50 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/50 border border-rose-200 dark:border-rose-800"
                          : "bg-stone-100 dark:bg-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-600"
                      )}
                    >
                      <Heart size={18} className={isSaved(selectedJob.id) ? "fill-current" : ""} />
                      <span className="text-sm sm:text-base">{isSaved(selectedJob.id) ? t('jobSearch.saved') : t('jobSearch.saveJob')}</span>
                    </button>

                    <Link
                      to={buildCoverLetterUrl(selectedJob, 1000)}
                      onClick={() => setSelectedJob(null)}
                      className="flex items-center justify-center gap-2 py-3 bg-[var(--c-bg)] dark:bg-[var(--c-bg)]/40 text-[var(--c-text)] dark:text-[var(--c-text)] hover:bg-[var(--c-accent)]/40 dark:hover:bg-[var(--c-bg)]/50 rounded-xl font-medium transition-colors border border-[var(--c-accent)]/60 dark:border-[var(--c-accent)]/50 min-h-[48px]"
                    >
                      <FileText size={18} />
                      <span className="text-sm sm:text-base">{t('jobSearch.writePersonalLetter')}</span>
                    </Link>

                    {/* O9: CV:t mot annonsen, samma bro som brevet. */}
                    <Link
                      to={buildCvAdaptUrl(selectedJob)}
                      onClick={() => setSelectedJob(null)}
                      className="flex items-center justify-center gap-2 py-3 bg-[var(--c-bg)] dark:bg-[var(--c-bg)]/40 text-[var(--c-text)] dark:text-[var(--c-text)] hover:bg-[var(--c-accent)]/40 dark:hover:bg-[var(--c-bg)]/50 rounded-xl font-medium transition-colors border border-[var(--c-accent)]/60 dark:border-[var(--c-accent)]/50 min-h-[48px]"
                    >
                      <FileText size={18} />
                      <span className="text-sm sm:text-base">{t('jobSearch.adaptCvLong')}</span>
                    </Link>

                    {/* AIX1: annonsen i enkla ord, med citat ur texten. */}
                    <AnnonsForklaring
                      storlek="stor"
                      annons={{ id: selectedJob.id, titel: selectedJob.headline, foretag: selectedJob.employer?.name, text: selectedJob.description?.text ?? '' }}
                    />

                    {/* AIX9: skälen rad för rad, med citat ur annonsen och CV:t. Inget procenttal. */}
                    <AnnonsMatchning
                      annons={{ id: selectedJob.id, titel: selectedJob.headline, foretag: selectedJob.employer?.name, text: selectedJob.description?.text ?? '' }}
                    />
                  </div>

                  <button
                    onClick={() => {
                      setApplicationModalJob(selectedJob)
                      setSelectedJob(null)
                    }}
                    className="flex items-center justify-center gap-2 w-full py-3 bg-[var(--c-solid)] dark:bg-[var(--c-solid)] text-white rounded-xl font-medium hover:bg-[var(--c-solid)]/90 dark:hover:bg-[var(--c-solid)] transition-colors min-h-[48px]"
                  >
                    <Send size={18} />
                    <span className="text-sm sm:text-base">{t('jobSearch.createApplication')}</span>
                  </button>

                  {selectedJob.application_details?.url && (
                    <a
                      href={selectedJob.application_details.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-2 w-full py-3 bg-stone-100 dark:bg-stone-700 text-stone-700 dark:text-stone-300 rounded-xl font-medium hover:bg-stone-200 dark:hover:bg-stone-600 transition-colors min-h-[48px]"
                    >
                      <ExternalLink size={18} />
                      <span className="text-sm sm:text-base">{t('jobSearch.applyDirectlyAtAF')}</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Application Modal */}
      {applicationModalJob && (
        <CreateApplicationModal
          job={applicationModalJob}
          isOpen={!!applicationModalJob}
          onClose={() => setApplicationModalJob(null)}
          onSuccess={refreshSavedJobs}
        />
      )}
    </div>
  );
}

// Enhanced Saved Jobs Tab
function SavedJobsTab() {
  const { t, i18n } = useTranslation();
  const { confirm } = useConfirmDialog();
  const navigate = useNavigate();
  const { savedJobs, removeJob, updateJobStatus, isLoaded, error: hamtfel, refresh } = useSavedJobs();
  const [filter] = useState<'all' | SavedJob['status']>('all');
  const [sortBy, setSortBy] = useState<'date' | 'company' | 'status'>('date');

  // Bara sparade (inte sökta). `arSparat` tar med INTERESTED — med
  // `=== 'saved'` syntes fyra rader i prod inte under Sparade (2026-09-22).
  const onlySaved = useMemo(() =>
    savedJobs.filter(j => arSparat(j.status)),
    [savedJobs]
  );

  const filteredJobs = useMemo(() => {
    const jobs = filter === 'all' ? onlySaved : onlySaved.filter(j => j.status === filter);

    // Sort
    return jobs.sort((a, b) => {
      switch (sortBy) {
        case 'company':
          return (a.jobData?.employer?.name || '').localeCompare(b.jobData?.employer?.name || '');
        case 'status':
          return a.status.localeCompare(b.status);
        case 'date':
        default:
          return new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime();
      }
    });
  }, [onlySaved, filter, sortBy]);

  const handleMarkAsApplied = async (jobId: string) => {
    await updateJobStatus(jobId, 'applied');
  };

  if (!isLoaded) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[var(--c-solid)] dark:border-[var(--c-solid)]" />
      </div>
    );
  }

  // Ett hämtfel är inte "inga sparade jobb" — tre lägen: laddar / fel / klart.
  if (hamtfel && savedJobs.length === 0) {
    return (
      <Card className="bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700">
        <ErrorState title={t('jobSearch.somethingWentWrong')} message={hamtfel} onRetry={() => { void refresh() }} />
      </Card>
    );
  }

  if (onlySaved.length === 0) {
    return (
      <Card className="bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700">
        <EmptyState headingLevel="h2"
          illustration="jobb"
          title={t('jobSearch.noSavedJobsTitle')}
          description={t('jobSearch.noSavedJobsDesc')}
          action={{
            label: t('jobSearch.title'),
            onClick: () => navigate('/job-search'),
          }}
        />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header with stats and filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-stone-900 dark:text-stone-100">{t('jobSearch.savedJobsHeading', 'Sparade jobb')}</h2>
          <p className="text-sm text-stone-700 dark:text-stone-400">{t('jobSearch.savedJobsCount', { count: onlySaved.length, defaultValue_one: '{{count}} jobb sparat', defaultValue_other: '{{count}} jobb sparade' })}</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label={t('jobSearch.sortSavedJobs', 'Sortera sparade jobb')}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'date' | 'company' | 'status')}
            className="px-3 py-2 text-sm border border-stone-200 dark:border-stone-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--c-solid)] dark:focus:ring-[var(--c-solid)] bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100"
          >
            <option value="date">{t('jobSearch.sortLatestSaved')}</option>
            <option value="company">{t('jobSearch.sortCompanyAZ')}</option>
          </select>
        </div>
      </div>

      {/* Jobs list */}
      <MotionList className="grid gap-4 md:grid-cols-2">
        {filteredJobs.map((job) => {
          const jobData = job.jobData;
          return (
            <Card key={job.id} className="p-5 hover:border-[var(--c-accent)] dark:hover:border-[var(--c-solid)] hover:shadow-[var(--shadow-hover)] transition-[border-color,box-shadow] bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700">
              <div className="flex items-start gap-4">
                {/* Company logo placeholder */}
                <div className="w-12 h-12 bg-stone-100 dark:bg-stone-700 rounded-xl flex items-center justify-center flex-shrink-0">
                  <Building2 className="w-6 h-6 text-stone-600 dark:text-stone-400" />
                </div>

                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-stone-900 dark:text-stone-100 line-clamp-1">
                    {jobData?.headline || t('jobSearch.unknownJob', 'Okänd tjänst')}
                  </h3>
                  <p className="text-sm text-stone-600 dark:text-stone-400 flex items-center gap-1 mt-0.5">
                    <Briefcase className="w-3.5 h-3.5" />
                    {jobData?.employer?.name || t('common.employerNotSpecified')}
                  </p>
                  {jobData?.workplace_address?.municipality && (
                    <p className="text-sm text-stone-700 dark:text-stone-400 flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3.5 h-3.5" />
                      {jobData.workplace_address.municipality}
                    </p>
                  )}

                  {/* Saved date */}
                  <p className="text-xs text-stone-600 dark:text-stone-400 mt-2 flex items-center gap-1">
                    <Clock className="w-3 h-3" aria-hidden="true" />
                    {t('jobSearch.saved')} {kortDatum(job.savedAt, i18n.language)}
                  </p>
                </div>

                {/* Actions */}
                <div className="flex flex-col gap-2">
                  <button
                    onClick={() => handleMarkAsApplied(job.id)}
                    className="p-2 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 rounded-lg transition-colors text-stone-600 dark:text-stone-400 hover:text-emerald-600 dark:hover:text-emerald-400"
                    title={t('jobSearch.markAsApplied')}
                  >
                    <CheckCircle className="w-5 h-5" />
                  </button>
                  <button
                    onClick={async () => {
                      const ok = await confirm({
                        title: t('jobSearch.removeSavedTitle', 'Ta bort jobbet?'),
                        message: t('jobSearch.removeSavedConfirm', 'Ta bort detta sparade jobb?'),
                        confirmText: t('common.delete'),
                        cancelText: t('common.cancel'),
                        variant: 'danger',
                      });
                      if (ok) removeJob(job.id);
                    }}
                    className="p-2 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-colors text-stone-600 dark:text-stone-400 hover:text-red-600 dark:hover:text-red-400"
                    title={t('common.delete')}
                    aria-label={t('common.delete')}
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Footer with link */}
              {jobData?.webpage_url && (
                <div className="mt-4 pt-3 border-t border-stone-100 dark:border-stone-700 flex justify-end">
                  <a
                    href={jobData.webpage_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-sm text-[var(--c-text)] dark:text-[var(--c-text)] hover:text-[var(--c-text)] dark:hover:text-[var(--c-text)] font-medium"
                  >
                    <ExternalLink className="w-4 h-4" />
                    {t('jobSearch.viewAd', 'Visa annons')}
                  </a>
                </div>
              )}
            </Card>
          );
        })}
      </MotionList>
    </div>
  );
}

// ApplicationsTab, AlertsTab, MatchningTab are imported from @/components/jobs/

// Main component with routing
export default function JobSearch() {
  const { t } = useTranslation();
  const { savedJobs } = useSavedJobs();
  const { isFocusMode, leaveWizard } = useFocusMode();

  if (isFocusMode) {
    return (
      <PageFocusShell
        title={t('jobSearch.title', 'Hitta jobb')}
        icon={Search}
        domain="activity"
      >
        <FocusJobSearchWizard onExit={leaveWizard} />
      </PageFocusShell>
    );
  }

  // Build tabs with translated labels. Slumpjobbet hade en hårdkodad label och
  // stod kvar på svenska i engelskt gränssnitt (RD6, 2026-09-27).
  const jobSearchTabs = jobSearchTabDefs.map((tab) => ({
    ...tab,
    label: t(tab.labelKey),
  }));

  // Live header stats — derived from saved jobs (no extra fetch).
  // Chips med värde 0 visas INTE: "0 sparade · 0 ansökta · 0 intervjuer" i
  // hjälteposition är prestationsspråk (DESIGN.md §2) och ett dagligt kvitto
  // på misslyckande för den som inte kommit igång. Tomt läge = inga chips.
  const headerStats = [
    {
      label: t('jobSearch.headerStats.saved', { count: savedJobs.filter(j => arSparat(j.status)).length }),
      value: savedJobs.filter(j => arSparat(j.status)).length,
      icon: Bookmark,
      to: '/job-search/saved',
    },
    {
      label: t('jobSearch.headerStats.applied', { count: savedJobs.filter(j => j.status === 'applied').length }),
      value: savedJobs.filter(j => j.status === 'applied').length,
      icon: Send,
      to: '/applications',
    },
    {
      label: t('jobSearch.headerStats.interviews', { count: savedJobs.filter(j => j.status === 'interview').length }),
      value: savedJobs.filter(j => j.status === 'interview').length,
      icon: MessageSquare,
      to: '/applications',
    },
  ].filter(s => s.value > 0);

  return (
    <>
      <PageLayout
        title={t('jobSearch.title')}
        subtitle={t('jobSearch.subtitle')}
        tabs={jobSearchTabs}
        tabVariant="glass"
        className="sidbredd"
        domain="activity"
        stats={headerStats.length > 0 ? headerStats : undefined}
      >
        <Routes>
          <Route index element={<SearchTab />} />
          <Route path="daily" element={<DailyJobTab />} />
          <Route path="slumpjobbet" element={<SlumpjobbetTab />} />
          <Route path="saved" element={<SavedJobsTab />} />
          <Route path="alerts" element={<AlertsTab />} />
          <Route path="matches" element={<MatchningTab />} />
          {/* Redirect old paths to the dedicated Applications page */}
          <Route path="applications" element={<Navigate to="/applications" replace />} />
          <Route path="crm" element={<Navigate to="/applications/contacts" replace />} />
          <Route path="culture" element={<Navigate to="/applications" replace />} />
          <Route path="*" element={<Navigate to="/job-search" replace />} />
        </Routes>
      </PageLayout>
    </>
  );
}
