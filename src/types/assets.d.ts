/**
 * Next.js normally writes these declarations into next-env.d.ts during a
 * build. Declaring them here as well means `tsc --noEmit` passes on a clean
 * checkout, before anything has been built.
 */
declare module '*.css';
declare module '*.scss';
declare module '*.svg' {
  const content: string;
  export default content;
}
