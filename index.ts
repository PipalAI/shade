import type { UiExtension } from '../../lib/ui-extensions';
import Appearance from './Appearance.svelte';
import { appearanceCommands } from './appearance/commands';
import Home from './Home.svelte';
import Notes from './Notes.svelte';
import { noteCommands, searchNotes } from './notes/commands.js';

export default {
  id: 'shade',
  appearance: Appearance,
  newConversation: Home,
  headerActions: Notes,
  commands: [...appearanceCommands, ...noteCommands],
  search: searchNotes
} satisfies UiExtension;
