import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import {useAppStore} from './useAppStore';
import {readStoredTheme} from '../utils/app';

const original=Object.getOwnPropertyDescriptor(document,'startViewTransition');
const media=(matches:boolean):MediaQueryList=>({matches,media:'(prefers-reduced-motion: reduce)',onchange:null,addListener:vi.fn(),removeListener:vi.fn(),addEventListener:vi.fn(),removeEventListener:vi.fn(),dispatchEvent:vi.fn(()=>false)});
const setApi=(value:unknown)=>Object.defineProperty(document,'startViewTransition',{configurable:true,writable:true,value});
const transition=()=>({ready:Promise.resolve(),finished:Promise.resolve()});
beforeEach(()=>{
  window.localStorage.clear();
  vi.spyOn(window,'matchMedia').mockImplementation(()=>media(false));
  setApi(undefined);
  useAppStore.getState().setTheme('light');
});
afterEach(()=>{
  vi.restoreAllMocks();
  if(original)Object.defineProperty(document,'startViewTransition',original);
  else Reflect.deleteProperty(document,'startViewTransition');
  useAppStore.getState().setTheme('light');
});
const expectDark=()=>{
  expect(useAppStore.getState().theme).toBe('dark');
  expect(document.documentElement.classList.contains('dark')).toBe(true);
  expect(readStoredTheme()).toBe('dark');
};

test('sin View Transition cambia el tema directo y persiste',()=>{
  useAppStore.getState().toggleTheme(); expectDark();
});
test('con View Transition aplica el mismo cambio en el callback',()=>{
  const api=vi.fn((update:()=>void)=>{update();return transition();});setApi(api);
  useAppStore.getState().toggleTheme(); expect(api).toHaveBeenCalledOnce();expectDark();
});
test('reducir movimiento evita por completo la API aunque esté disponible',()=>{
  const api=vi.fn();setApi(api);vi.mocked(window.matchMedia).mockImplementation(()=>media(true));
  useAppStore.getState().toggleTheme();expect(api).not.toHaveBeenCalled();expectDark();
});
test.each([false,true])('si la API falla aplica el cambio una sola vez (callback previo: %s)', applied=>{
  setApi((update:()=>void)=>{if(applied)update();throw new Error('No disponible');});
  useAppStore.getState().toggleTheme();expectDark();
});
test('los clics rápidos diferidos se resuelven contra el tema vigente',()=>{
  const updates:Array<()=>void>=[];
  setApi((update:()=>void)=>{updates.push(update);return transition();});
  useAppStore.getState().toggleTheme();useAppStore.getState().toggleTheme();
  updates.forEach(update=>update());
  expect(useAppStore.getState().theme).toBe('light');
  expect(document.documentElement.classList.contains('dark')).toBe(false);
});
test('una captura omitida no genera rechazo sin manejar ni pierde el cambio',async()=>{
  setApi((update:()=>void)=>{update();return {ready:Promise.reject(new Error('Captura omitida')),finished:Promise.resolve()};});
  useAppStore.getState().toggleTheme();await Promise.resolve();expectDark();
});
