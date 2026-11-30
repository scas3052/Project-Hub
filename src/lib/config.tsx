import { createContext, useContext } from 'react';
import type { Config } from '../types';

export const ConfigContext = createContext<Config>({
  mode: 'local',
  reason: null,
  editKeyRequired: false,
  maxUploadMb: 100,
});

export function useConfig() {
  return useContext(ConfigContext);
}
