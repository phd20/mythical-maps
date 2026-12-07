export interface TestLibraryPreset {
  id: string;
  name: string;
  style: Record<string, string>;
}
export const TEST_LIBRARY: TestLibraryPreset[];
export function withTestLibrary<T extends object>(data: T): T & { presetLibrary: TestLibraryPreset[] };
