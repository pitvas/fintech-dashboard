import { Routes } from '@angular/router';
import { Dashboard } from './dashboard';

export const dashboardRoutes: Routes = [
  {
    path: '',
    component: Dashboard,
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'market' },
      {
        path: 'market',
        title: 'Live market',
        loadComponent: () => import('../pages/market-page/market-page').then((m) => m.MarketPage),
      },
      {
        path: 'settings',
        title: 'Producer settings',
        loadComponent: () =>
          import('../pages/settings-page/settings-page').then((m) => m.SettingsPage),
      },
      { path: '**', redirectTo: 'market' },
    ],
  },
];
