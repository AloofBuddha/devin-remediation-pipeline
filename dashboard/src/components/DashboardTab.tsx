import { duration } from '../format';
import type { Overview } from '../types';
import { DevinAnalyticsPanel } from './DevinAnalytics';
import { EventLog } from './EventLog';
import { MetricCard } from './MetricCard';
import { Panel } from './Panel';
import { TaskList } from './TaskList';
import { ThroughputChart } from './ThroughputChart';

/** The live operations view — remediation tasks take center stage. */
export function DashboardTab({ data }: { data: Overview }) {
  const { metrics } = data;
  const active = metrics.byStatus.queued + metrics.byStatus.running + metrics.byStatus.pr_open;
  const successRate =
    metrics.successRate === null ? '—' : `${Math.round(metrics.successRate * 100)}%`;
  const avgPr =
    metrics.avgTimeToPrMs === null ? undefined : `avg ${duration(metrics.avgTimeToPrMs)} to PR`;

  return (
    <div className="space-y-3">
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard label="Total tasks" value={String(metrics.total)} hint={`${active} active`} />
        <MetricCard
          label="Success rate"
          value={successRate}
          accent="green"
          hint={`${metrics.byStatus.completed} done · ${metrics.byStatus.failed} failed`}
        />
        <MetricCard
          label="Pull requests"
          value={String(metrics.prsOpened)}
          accent="violet"
          hint={avgPr}
        />
        <MetricCard
          label="ACUs consumed"
          value={metrics.totalAcusConsumed.toFixed(1)}
          accent="amber"
          hint="across pipeline tasks"
        />
      </section>

      <Panel
        title="Devin analytics"
        subtitle="First-party metrics from Devin's v3 API — not derived from GitHub"
        expandable
      >
        <DevinAnalyticsPanel analytics={data.devinAnalytics} />
      </Panel>

      <Panel title="Throughput" subtitle="Tasks created per hour, last 24h" expandable>
        <ThroughputChart throughput={metrics.throughput} />
      </Panel>

      {/* The centerpiece: live remediations take 3/4, the activity log rides alongside.
          A fixed row height keeps both panels exactly the same length. */}
      <div className="grid gap-3 lg:h-[34rem] lg:grid-cols-4">
        <div className="lg:col-span-3">
          <Panel
            title="Remediation tasks"
            subtitle={`${data.tasks.length} tracked · ${active} active · click a card for full detail`}
            expandable
          >
            <TaskList tasks={data.tasks} />
          </Panel>
        </div>
        <div className="lg:col-span-1">
          <Panel title="Activity log" subtitle="Live event stream" expandable>
            <EventLog events={data.events} />
          </Panel>
        </div>
      </div>
    </div>
  );
}
