import { useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useSheets } from '@/context/SheetsContext';

const NONE: never[] = [];

/**
 * Data behind the store badges and reminders in the app shell. It is requested only once the user
 * has been on a dashboard or store page, so other modules do not pull store data on their own.
 */
export function useStoreBadgeData() {
    const { pathname } = useLocation();
    const sheets = useSheets();
    const wanted = useRef(false);
    if (pathname === '/' || pathname.startsWith('/dashboard') || pathname.startsWith('/store')) {
        wanted.current = true;
    }

    // Reading a field from useSheets() is what triggers its load.
    return wanted.current
        ? {
            indentSheet: sheets.indentSheet,
            storeInSheet: sheets.storeInSheet,
            issueSheet: sheets.issueSheet,
            paymentsSheet: sheets.paymentsSheet,
        }
        : { indentSheet: NONE, storeInSheet: NONE, issueSheet: NONE, paymentsSheet: NONE };
}
