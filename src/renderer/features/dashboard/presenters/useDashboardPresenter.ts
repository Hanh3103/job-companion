import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ActivityApi, DashboardData } from '../../../../shared/contracts/activity';
import { activityClient } from '../../activity/activityClient';
import { buildDashboard } from '../models/dashboardModel';

export function useDashboardPresenter(client: ActivityApi = activityClient) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => new Date().toISOString());
  const request = useRef(false);

  const load = useCallback(async (): Promise<void> => {
    if (request.current) return;
    request.current = true;
    setIsLoading(true);
    setError('');
    try {
      const result = await client.dashboard();
      if (result.ok) setData(result.data);
      else setError(result.message);
      setNow(new Date().toISOString());
    } catch {
      setError('Could not load the dashboard. Retry loading local data.');
    } finally {
      request.current = false;
      setIsLoading(false);
    }
  }, [client]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => setNow(new Date().toISOString()), 60000);
    const onFocus = (): void => { void load(); };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [load]);

  const dashboard = useMemo(() => data ? buildDashboard(data, now) : null, [data, now]);
  return { dashboard, isLoading, error, load };
}
