import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';

export default tseslint.config(
	{ ignores: ['dist'] },
	{
		extends: [js.configs.recommended, ...tseslint.configs.recommended],
		files: ['**/*.{ts,tsx}'],
		languageOptions: {
			ecmaVersion: 2020,
			globals: globals.browser
		},
		plugins: {
			'react-hooks': reactHooks,
			'react-refresh': reactRefresh
		},
		rules: {
			...reactHooks.configs.recommended.rules,
			'react-refresh/only-export-components': ['warn', { allowConstantExport: true }]
		}
	},
	// PMS data lives on the server. The old browser cache keys (pcb_*) may only be touched by the recovery tools.
	{
		files: ['src/systems/pms/**/*.{ts,tsx}'],
		ignores: ['src/systems/pms/utils/legacyData.ts', 'src/systems/pms/utils/legacyRecovery.ts', 'src/systems/pms/utils/localStorageMigrator.ts', 'src/systems/pms/utils/storageManager.ts', 'src/systems/pms/utils/fileStorage.ts'],
		rules: {
			'no-restricted-syntax': ['error', {
				selector: "Literal[value=/^pcb_/]",
				message: 'PMS data is stored on the server. Do not use the old pcb_* browser cache keys.'
			}]
		}
	}
);
