import { useQuery } from '@tanstack/react-query'
import { aktivitetsplanApi, type ActivityPlan } from '@/services/aktivitetApi'
import { manadGranser } from '@/services/aktivitetslogg'
import { faktaredogorelse, type Redogorelsemening } from '@/services/manadsunderlagText'
import { orgApi } from '@/services/orgApi'
import { regelverkForPlan } from './orgTypVisning'

export type RedogorelsePlan = Pick<ActivityPlan, 'id' | 'org_id' | 'start_date' | 'end_date' | 'status'>

export interface Faktaredogorelse {
  /** `null` = laddar, fel eller ingen plan vald. */
  meningar: Redogorelsemening[] | null
  fel: boolean
  forsokIgen: () => void
}

/** AIX12: faktaredogörelsen för en plan och stödmånad, ur samma pass som PDF:en. */
export function useFaktaredogorelse(plan: RedogorelsePlan | null, ym: string): Faktaredogorelse {
  const passQ = useQuery({
    queryKey: ['manadsunderlag-pass', plan?.id, ym],
    queryFn: () => {
      const g = manadGranser(ym)
      return aktivitetsplanApi.listSessions(plan!.id, g.from, g.to)
    },
    enabled: plan !== null,
    staleTime: 0,
  })
  // Går medlemskapen inte att läsa gäller kommunens ord, som i PDF:en.
  const orgQ = useQuery({
    queryKey: ['manadsunderlag-medlemskap'],
    queryFn: () => orgApi.myMemberships().catch(() => null),
    enabled: plan !== null,
  })
  return {
    meningar: plan && passQ.data && !orgQ.isPending
      ? faktaredogorelse({ ym, plan, sessions: passQ.data, regelverk: orgQ.data ? regelverkForPlan(orgQ.data, plan.org_id) : null })
      : null,
    fel: passQ.isError,
    forsokIgen: () => void passQ.refetch(),
  }
}
