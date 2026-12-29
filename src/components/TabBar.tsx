import { House, NotebookText, Plus, Trophy, UserRound, type LucideIcon } from 'lucide-react';

export type TabId = 'home' | 'records' | 'milestones' | 'profile';

interface TabDef {
  id: TabId;
  label: string;
  icon: LucideIcon;
}

const LEFT_TABS: TabDef[] = [
  { id: 'home', label: '首页', icon: House },
  { id: 'records', label: '记录', icon: NotebookText },
];

const RIGHT_TABS: TabDef[] = [
  { id: 'milestones', label: '里程碑', icon: Trophy },
  { id: 'profile', label: '我的', icon: UserRound },
];

interface Props {
  active: TabId;
  onChange: (tab: TabId) => void;
  onAdd: () => void;
}

export function TabBar({ active, onChange, onAdd }: Props) {
  const renderTab = (tab: TabDef) => {
    const Icon = tab.icon;
    const isActive = active === tab.id;
    return (
      <button
        key={tab.id}
        type="button"
        className={`tab-item ${isActive ? 'is-active' : ''}`}
        onClick={() => onChange(tab.id)}
        aria-current={isActive ? 'page' : undefined}
      >
        <span className="tab-icon-wrap">
          <Icon size={21} strokeWidth={isActive ? 2.3 : 1.9} />
        </span>
        <span className="tab-label">{tab.label}</span>
      </button>
    );
  };

  return (
    <nav className="tabbar" aria-label="主导航">
      {LEFT_TABS.map(renderTab)}
      <div className="tab-fab-slot">
        <button type="button" className="tab-fab" onClick={onAdd} aria-label="记录一次训练">
          <Plus size={26} strokeWidth={2.6} />
        </button>
        <span className="tab-fab-label">打卡</span>
      </div>
      {RIGHT_TABS.map(renderTab)}
    </nav>
  );
}
