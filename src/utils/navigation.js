export const TAB_TO_PATH = {
  dashboard: '/',
  roadmap: '/roadmap',
  'learning-plan': '/learning-plan',
  stats: '/statistics',
  achievements: '/achievements',
  trajectory: '/trajectory',
  settings: '/settings',
};

export const PATH_TO_TAB = {
  '/': 'dashboard',
  '/roadmap': 'roadmap',
  '/learning-plan': 'learning-plan',
  '/statistics': 'stats',
  '/growth': 'stats',
  '/achievements': 'achievements',
  '/trajectory': 'trajectory',
  '/settings': 'settings',
};

export const TAB_TITLES = {
  dashboard: 'Now | Learning Tracker',
  roadmap: 'World Roadmap | Learning Tracker',
  'learning-plan': 'Learning Path | Learning Tracker',
  stats: 'Growth & Analytics | Learning Tracker',
  achievements: 'Learning Archive | Learning Tracker',
  trajectory: 'Trajectory & Capabilities | Learning Tracker',
  settings: 'Identity & Settings | Learning Tracker',
  'not-found': 'Page Not Found (404) | Learning Tracker',
};

export const navItems = [
    { id: 'dashboard', label: 'Now', description: 'Dashboard and focus timer', icon: '⚡' },
    { id: 'roadmap', label: 'World', description: 'Roadmap and topics', icon: '🗺️' },
    { id: 'learning-plan', label: 'Path', description: 'Study plan and schedule', icon: '🧭' },
    { id: 'stats', label: 'Growth', description: 'Progress, mastery and study history', icon: '📈' },
    { id: 'achievements', label: 'Archive', description: 'Achievements and saved reflections', icon: '🏛️' },
    { id: 'trajectory', label: 'Trajectory', description: 'Skills and career goals', icon: '🎯' },
    { id: 'settings', label: 'Identity', description: 'Profile, devices and settings', icon: '🎛️' },
  ];
