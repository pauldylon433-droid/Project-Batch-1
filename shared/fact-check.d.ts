import type { FactItem, FactCheck, FactCheckMethod } from '@/types';

export function extractNumbers(text: string): { value: number; unit: string; raw: string }[];
export function extractCnNumbers(text: string): { value: number; unit: string; raw: string }[];
export function classifyFact(fact: FactItem): FactCheckMethod;
export function checkNumberFact(fact: FactItem, englishText: string): { status: FactCheck['status']; evidence: string; note: string };
export function runLocalFactChecks(facts: FactItem[], englishText: string): FactCheck[];
export function mergeFactChecks(localChecks: FactCheck[], modelChecks: Partial<FactCheck>[]): FactCheck[];
export function summarizeFactChecks(checks: FactCheck[]): {
  total: number; present: number; absent: number; changed: number; needsConfirm: number;
};
