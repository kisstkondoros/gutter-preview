import { defineConfig, type UserConfig } from 'tsdown';

const shared: UserConfig = {
    format: ['cjs'] as const,
    outDir: 'dist',
    sourcemap: true,
    outputOptions: {
        entryFileNames: '[name].js',
        codeSplitting: false,
    },
    deps: {
        alwaysBundle: [/.*/],
        neverBundle: ['vscode'],
        onlyBundle: false,
    },
};

export default defineConfig([
    {
        ...shared,
        entry: { extension: './src/extension.ts' },
        clean: true,
    },
    {
        ...shared,
        entry: { server: './src/server/server.ts' },
        clean: false,
    },
]);
