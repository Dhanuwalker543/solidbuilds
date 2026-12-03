import { Routes } from '@angular/router';
import {
  adminAuthGuard,
  adminGuestGuard,
  userAuthGuard,
  userGuestGuard,
} from './core/guards/auth.guards';
import { AdminLayoutComponent } from './layouts/admin-layout/admin-layout.component';
import { PublicLayoutComponent } from './layouts/public-layout/public-layout.component';

export const routes: Routes = [
  {
    path: 'admin/login',
    canActivate: [adminGuestGuard],
    loadComponent: () =>
      import('./features/admin/login/admin-login.component').then((m) => m.AdminLoginComponent),
  },
  {
    path: 'admin',
    component: AdminLayoutComponent,
    canActivate: [adminAuthGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/admin/dashboard/admin-dashboard.component').then((m) => m.AdminDashboardComponent),
      },
      {
        path: 'applications',
        loadComponent: () =>
          import('./features/admin/applications/admin-applications.component').then((m) => m.AdminApplicationsComponent),
      },
      {
        path: 'telegram',
        loadComponent: () =>
          import('./features/admin/telegram/admin-telegram.component').then((m) => m.AdminTelegramComponent),
      },
      {
        path: 'categories',
        loadComponent: () =>
          import('./features/admin/categories/admin-categories.component').then((m) => m.AdminCategoriesComponent),
      },
      {
        path: 'users',
        loadComponent: () =>
          import('./features/admin/users/admin-users.component').then((m) => m.AdminUsersComponent),
      },
      {
        path: 'reviews',
        loadComponent: () =>
          import('./features/admin/reviews/admin-reviews.component').then((m) => m.AdminReviewsComponent),
      },
      {
        path: 'analytics',
        loadComponent: () =>
          import('./features/admin/analytics/admin-analytics.component').then((m) => m.AdminAnalyticsComponent),
      },
      {
        path: 'reports',
        loadComponent: () =>
          import('./features/admin/reports/admin-reports.component').then((m) => m.AdminReportsComponent),
      },
      {
        path: 'support',
        loadComponent: () =>
          import('./features/admin/support/admin-support.component').then((m) => m.AdminSupportComponent),
      },
      {
        path: 'security',
        loadComponent: () =>
          import('./features/admin/security/admin-security.component').then((m) => m.AdminSecurityComponent),
      },
      {
        path: 'coffee',
        loadComponent: () =>
          import('./features/admin/coffee/admin-coffee.component').then((m) => m.AdminCoffeeComponent),
      },
      {
        path: 'settings',
        loadComponent: () =>
          import('./features/admin/settings/admin-settings.component').then((m) => m.AdminSettingsComponent),
      },
    ],
  },
  {
    path: '',
    component: PublicLayoutComponent,
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./features/storefront/home/home.component').then((m) => m.HomeComponent),
      },
      {
        path: 'applications',
        loadComponent: () =>
          import('./features/storefront/applications/applications-catalog.component').then((m) => m.ApplicationsCatalogComponent),
      },
      {
        path: 'applications/:id',
        loadComponent: () =>
          import('./features/storefront/applications/application-detail.component').then((m) => m.ApplicationDetailComponent),
      },
      {
        path: 'categories',
        loadComponent: () =>
          import('./features/storefront/categories/categories-browse.component').then((m) => m.CategoriesBrowseComponent),
      },
      {
        path: 'trending',
        loadComponent: () =>
          import('./features/storefront/trending/trending-page.component').then((m) => m.TrendingPageComponent),
      },
      {
        path: 'about',
        loadComponent: () =>
          import('./features/storefront/about/about-page.component').then((m) => m.AboutPageComponent),
      },
      {
        path: 'support',
        loadComponent: () =>
          import('./features/storefront/support/public-support.component').then((m) => m.PublicSupportComponent),
      },
      {
        path: 'login',
        canActivate: [userGuestGuard],
        loadComponent: () =>
          import('./features/account/login/user-login.component').then((m) => m.UserLoginComponent),
      },
      {
        path: 'register',
        canActivate: [userGuestGuard],
        loadComponent: () =>
          import('./features/account/register/user-register.component').then((m) => m.UserRegisterComponent),
      },
      {
        path: 'forgot-password',
        loadComponent: () =>
          import('./features/account/login/password-recovery.component').then((m) => m.PasswordRecoveryComponent),
      },
      {
        path: 'reset-password',
        loadComponent: () =>
          import('./features/account/login/password-recovery.component').then((m) => m.PasswordRecoveryComponent),
      },
      {
        path: 'profile',
        canActivate: [userAuthGuard],
        loadComponent: () =>
          import('./features/account/profile/user-profile.component').then((m) => m.UserProfileComponent),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
