import { createContext } from 'react';

/**
 * Set inside a Modal. What measureInWindow gives there starts at the top of the screen (the Modal covers the status
 * bar too), while on the app's own window it starts under it, which a dropdown has to know to open in the right place
 */
export const InModal = createContext(false);
