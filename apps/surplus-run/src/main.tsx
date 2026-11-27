import { EntityNameResolver } from '@microsoft/rayfin-lib';
import { Building2, Compass, FileCheck2, Info, PackagePlus, Scale, Truck } from 'lucide-react';

import { mountApp } from '@x10/shared/runtime';

import { App } from './App';
import { config } from './app.config';
import './index.css';

// The Fabric GraphQL backend names the Surplus list query `surplus` (an English plural that leaves "-us"
// words unchanged), while the client would ask for `surpluses`. Register the backend's name before any query.
EntityNameResolver.setCustomPlural('Surplus', 'Surplus');

const ICONS = [Compass, PackagePlus, Scale, Truck, Building2, FileCheck2, Info];

mountApp(
  {
    ...config,
    nav: config.nav.map((item, i) => {
      const Icon = ICONS[i];
      return { ...item, icon: Icon ? <Icon size={16} /> : undefined };
    }),
  },
  <App />,
);
