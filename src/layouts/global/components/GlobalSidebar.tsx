import React, { useEffect, useLayoutEffect, useRef, useState, useMemo } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useStoreBadgeData } from '@/hooks/useStoreBadgeData';
import { usePlatform } from '../context/PlatformContext';
import { filterByFirmAccess } from '@/lib/firmAccess';
import { useSidebarBadgeCounts } from '../hooks/useSidebarBadgeCounts';
import {
    getOrderedNavConfig,
    getSystemIdFromPath,
    type SystemNavConfig,
} from '../config/navConfig';
import { hasPageAccess, isSystemPermitted } from '@/components/element/PermissionGuard';
import type { UserPermissions } from '@/types/sheets';
import { getAccentStyle } from '../config/accentStyles';
import { AppIcon } from './AppIcon';
import { cn } from '@/lib/utils';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import {
    Sidebar,
    SidebarContent,
    SidebarGroup,
    SidebarGroupContent,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuItem,
    SidebarMenuButton,
    SidebarFooter,
    SidebarRail,
    useSidebar,
} from '@/components/ui/sidebar';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { LayoutDashboard, ChevronRight, KeyRound, ArrowLeft, Building2, FolderOpen } from 'lucide-react';
import { useActiveProject, setActiveProject } from '@/systems/pms/utils/activeProject';

gsap.registerPlugin(useGSAP);

/**
 * Animated expand/collapse wrapper using CSS Grid transition for robust,
 * glitch-free accordion behavior across system sections and sub-menus.
 */
const CollapsibleSection: React.FC<{
    isOpen: boolean;
    children: React.ReactNode;
    className?: string;
}> = ({ isOpen, children, className }) => {
    return (
        <div
            className={cn(
                'grid transition-all duration-200 ease-out',
                isOpen
                    ? 'grid-rows-[1fr] opacity-100'
                    : 'grid-rows-[0fr] opacity-0 pointer-events-none',
                className
            )}
        >
            <div className="overflow-hidden">{children}</div>
        </div>
    );
};

export const GlobalSidebar: React.FC = () => {
    const { user } = useAuth();
    const { activeSystemId, setActiveSystemId } = usePlatform();
    const { isMobile, openMobile, setOpenMobile, state, setOpen } = useSidebar();
    const location = useLocation();
    const navigate = useNavigate();
    const contentRef = useRef<HTMLDivElement>(null);
    const isRail = !isMobile && state === 'collapsed';

    const activeProject = useActiveProject();
    const isPmsProjectsPage = location.pathname.startsWith('/pms/projects');

    const targetSystemId = getSystemIdFromPath(location.pathname);
    const effectiveActiveSystemId = targetSystemId !== 'global' ? targetSystemId : activeSystemId;

    useGSAP(
        () => {
            if (!contentRef.current) return;
            const sections = contentRef.current.querySelectorAll(
                ':scope > [data-slot="sidebar-group"]'
            );
            if (!sections.length) return;
            gsap.killTweensOf(sections);
            gsap.fromTo(
                sections,
                { autoAlpha: 0.4, y: 3 },
                {
                    autoAlpha: 1,
                    y: 0,
                    duration: 0.16,
                    ease: 'power1.out',
                    stagger: 0.012,
                    force3D: true,
                    overwrite: 'auto',
                    clearProps: 'transform,visibility,opacity',
                }
            );
        },
        { dependencies: [effectiveActiveSystemId, isMobile ? openMobile : null], scope: contentRef, revertOnUpdate: true }
    );

    const { indentSheet, storeInSheet, issueSheet, paymentsSheet } = useStoreBadgeData();

    // Hybrid architecture: the active system section starts expanded;
    // other systems remain visible as collapsed sections in global mode.
    const [openSystems, setOpenSystems] = useState<Record<string, boolean>>(() => ({
        [targetSystemId]: true,
        [activeSystemId]: true,
    }));

    // Whenever location.pathname changes, auto-detect and expand the system containing the active route
    useEffect(() => {
        const currentTarget = getSystemIdFromPath(location.pathname);
        if (currentTarget && currentTarget !== 'global') {
            setOpenSystems((prev) => {
                if (prev[currentTarget]) return prev;
                return { ...prev, [currentTarget]: true };
            });
            if (activeSystemId !== currentTarget) {
                setActiveSystemId(currentTarget);
            }
        }
    }, [location.pathname, activeSystemId, setActiveSystemId]);

    // When activeSystemId switches, make sure that system is marked open
    useEffect(() => {
        if (activeSystemId && activeSystemId !== 'global') {
            setOpenSystems((prev) => {
                if (prev[activeSystemId]) return prev;
                return { ...prev, [activeSystemId]: true };
            });
        }
    }, [activeSystemId]);

    // If global dashboard is selected, show all permitted systems;
    // If a specific system is selected, only show that system's tabs.
    const visibleSystems: SystemNavConfig[] = useMemo(() => {
        const permitted = getOrderedNavConfig().filter(
            (system) => system.id !== 'global' && isSystemPermitted(user, system)
        );
        if (effectiveActiveSystemId === 'global') {
            return permitted;
        }
        const matched = permitted.filter((system) => system.id === effectiveActiveSystemId);
        return matched.length > 0 ? matched : permitted;
    }, [user, effectiveActiveSystemId]);

    // Non-blocking position adjustment for mobile drawer when opened
    useEffect(() => {
        if (isMobile && openMobile) {
            const timer = setTimeout(() => {
                const activeEl = contentRef.current?.querySelector<HTMLElement>('[data-active="true"]');
                if (activeEl) {
                    activeEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                }
            }, 100);
            return () => clearTimeout(timer);
        }
    }, [isMobile, openMobile]);

    const [openDropdowns, setOpenDropdowns] = useState<Record<string, boolean>>({});

    const toggleSystem = (systemId: string) => {
        setOpenSystems((prev) => {
            const currentIsOpen =
                typeof prev[systemId] === 'boolean'
                    ? prev[systemId]
                    : systemId === effectiveActiveSystemId ||
                      systemId === targetSystemId ||
                      effectiveActiveSystemId === 'global';
            return { ...prev, [systemId]: !currentIsOpen };
        });
    };

    const isPermitted = (gateKey?: string) => {
        if (!gateKey) return true;
        return hasPageAccess(user, undefined, 'VIEW', gateKey as keyof UserPermissions);
    };

    // Comprehensive pending count across all systems: Store, Checklist, Petty Cash, Document, HR, Maintenance, Repair
    const badgeCounts = useSidebarBadgeCounts({
        user,
        indentSheet,
        storeInSheet,
        issueSheet,
        paymentsSheet,
    });

    const getBadgeCount = (itemPath: string): number => {
        return badgeCounts[itemPath] || 0;
    };

    return (
        <Sidebar
            side="left"
            variant="inset"
            collapsible="icon"
            className="md:top-14 md:h-[calc(100vh-3.5rem)] bg-[#F8F9FB] dark:bg-[#111318] border-r border-black/[0.07] dark:border-white/[0.08]"
        >
            {/* Platform Header */}
            <SidebarHeader className="p-3 pb-2 border-b border-black/[0.06] dark:border-white/[0.06]">
                <NavLink
                    to="/dashboard"
                    onClick={() => {
                        setActiveSystemId('global');
                        if (isMobile) setOpenMobile(false);
                    }}
                    data-active={location.pathname === '/dashboard' ? 'true' : 'false'}
                    className={({ isActive }) =>
                        cn(
                            'flex items-center gap-2.5 px-2.5 py-2 rounded-md transition-colors no-underline text-xs',
                            isActive
                                ? 'bg-slate-200/70 dark:bg-slate-800/80 text-foreground font-semibold'
                                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/40 dark:hover:bg-slate-800/40 font-medium'
                        )
                    }
                >
                    <LayoutDashboard size={16} className="text-slate-500 shrink-0" />
                    <div className="flex flex-col min-w-0 group-data-[collapsible=icon]:hidden">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/70 leading-none">
                            Global Platform
                        </span>
                        <span className="text-xs font-semibold text-foreground truncate mt-0.5">
                            Dashboard
                        </span>
                    </div>
                </NavLink>
            </SidebarHeader>

            <SidebarContent className="py-2 custom-scrollbar [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:bg-slate-300/40 dark:[&::-webkit-scrollbar-thumb]:bg-slate-700/40 [&::-webkit-scrollbar-thumb]:rounded-full">
                {isRail ? (
                    <div className="flex flex-col items-center gap-2.5 pt-2">
                        {visibleSystems.map((system) => {
                            const isPrimary = system.id === activeSystemId;
                            return (
                                <Tooltip key={system.id}>
                                    <TooltipTrigger asChild>
                                        <button
                                            type="button"
                                            disabled={system.disabled}
                                            onClick={() => {
                                                if (system.disabled) return;
                                                setActiveSystemId(system.id);
                                                navigate(system.dashboardPath);
                                                setOpen(true);
                                            }}
                                            className={cn(
                                                'relative p-1.5 rounded-lg transition-colors',
                                                system.disabled
                                                    ? 'cursor-not-allowed opacity-50'
                                                    : 'cursor-pointer hover:bg-slate-200/50 dark:hover:bg-slate-800/50'
                                            )}
                                        >
                                            <AppIcon
                                                icon={system.icon}
                                                accentClassName={system.accentClassName}
                                                size="sm"
                                                active={isPrimary}
                                                disabled={system.disabled}
                                            />
                                            {isPrimary && !system.disabled && (
                                                <span className="absolute right-1 bottom-1 size-2 rounded-full bg-primary ring-2 ring-sidebar" />
                                            )}
                                        </button>
                                    </TooltipTrigger>
                                    <TooltipContent side="right">
                                        {system.name}
                                        {system.disabled ? ' (Coming Soon)' : ''}
                                    </TooltipContent>
                                </Tooltip>
                            );
                        })}
                    </div>
                ) : (
                    <div ref={contentRef} className="px-1.5 space-y-1">
                        <div className="px-2.5 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/60 group-data-[collapsible=icon]:hidden select-none">
                            Applications
                        </div>

                        {visibleSystems.map((system) => {
                            const accent = getAccentStyle(system.accentClassName);
                            const isOpen =
                                typeof openSystems[system.id] === 'boolean'
                                    ? openSystems[system.id]
                                    : system.id === effectiveActiveSystemId ||
                                      system.id === targetSystemId ||
                                      effectiveActiveSystemId === 'global';
                            const isPrimary = system.id === effectiveActiveSystemId;
                            const Icon = system.icon;
                            const systemPendingTotal = system.groups.reduce((acc, grp) => {
                                return acc + grp.items.filter((it) => !it.hidden).reduce((itemAcc, it) => itemAcc + getBadgeCount(it.path), 0);
                            }, 0);

                            return (
                                <SidebarGroup key={system.id} className="p-0">
                                    {/* System / Application Header Row */}
                                    <div
                                        role="button"
                                        tabIndex={0}
                                        aria-expanded={isOpen}
                                        onClick={() => !system.disabled && toggleSystem(system.id)}
                                        onKeyDown={(e) => {
                                            if (
                                                !system.disabled &&
                                                (e.key === 'Enter' || e.key === ' ')
                                            )
                                                toggleSystem(system.id);
                                        }}
                                        className={cn(
                                            'flex items-center justify-between px-2 py-1.5 my-0.5 rounded-lg text-sm transition-colors group-data-[collapsible=icon]:hidden select-none',
                                            system.disabled
                                                ? 'opacity-50 cursor-not-allowed text-muted-foreground'
                                                : 'cursor-pointer',
                                            isPrimary && !system.disabled
                                                ? 'bg-slate-200/60 dark:bg-slate-800/70 font-semibold text-foreground'
                                                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/35 dark:hover:bg-slate-800/40 font-medium'
                                        )}
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            {/* System Icon Badge: 18px icon with subtle soft container */}
                                            <div
                                                className={cn(
                                                    'p-1 rounded-md flex items-center justify-center shrink-0 transition-colors',
                                                    isPrimary
                                                        ? 'bg-primary/10 text-primary'
                                                        : 'bg-slate-200/50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400'
                                                )}
                                            >
                                                <Icon size={18} />
                                            </div>
                                            <span className="truncate text-sm font-semibold">
                                                {system.name}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                            {system.disabled && (
                                                <span className="text-[9px] font-normal text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                                                    Soon
                                                </span>
                                            )}
                                            {!system.disabled && !isOpen && systemPendingTotal > 0 && (
                                                <span className="bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[10px] font-bold px-1.5 py-0.2 rounded-md shrink-0">
                                                    {systemPendingTotal > 99 ? '99+' : systemPendingTotal}
                                                </span>
                                            )}
                                            {!system.disabled && (
                                                <ChevronRight
                                                    size={14}
                                                    className={cn(
                                                        'text-slate-400 transition-transform duration-200',
                                                        isOpen && 'rotate-90'
                                                    )}
                                                />
                                            )}
                                        </div>
                                    </div>

                                    {/* System Collapsible Content */}
                                    {!system.disabled && (
                                        <CollapsibleSection isOpen={isOpen}>
                                            <SidebarGroupContent className="pt-0.5 pb-1">
                                                <SidebarMenu className="space-y-0.5 pl-3 my-0.5">
                                                    {system.id === 'pms' && activeProject && !isPmsProjectsPage && (
                                                        <div className="mb-1.5 mr-1 rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-2 group-data-[collapsible=icon]:hidden">
                                                            <div className="flex items-center gap-2 min-w-0">
                                                                <Building2 size={14} className="text-emerald-600 shrink-0" />
                                                                <div className="min-w-0">
                                                                    <div className="text-[9px] font-bold uppercase tracking-wider text-emerald-700/80 leading-none">
                                                                        {activeProject.serialNo}
                                                                    </div>
                                                                    <div className="text-xs font-semibold truncate mt-0.5" title={activeProject.projectName}>
                                                                        {activeProject.projectName}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setActiveProject(null);
                                                                    navigate('/pms/projects');
                                                                    if (isMobile) setOpenMobile(false);
                                                                }}
                                                                className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-primary"
                                                            >
                                                                <ArrowLeft size={12} /> All Projects
                                                            </button>
                                                        </div>
                                                    )}
                                                    {system.groups
                                                        .flatMap((grp) => grp.items)
                                                        .filter((item) => !item.hidden && isPermitted(item.gateKey) && (!item.superAdminOnly || user?.role === 'SUPER_ADMIN'))
                                                        .filter((item) => {
                                                            if (system.id !== 'pms') return true;
                                                            const isRegistry = item.path === '/pms/projects';
                                                            // Registry page: only the project list.
                                                            // Inside a project: only that project's flow.
                                                            return activeProject && !isPmsProjectsPage ? !isRegistry : isRegistry;
                                                        })
                                                        .map((item, itemIndex, items) => {
                                                            const count = getBadgeCount(item.path);
                                                            const isSelected =
                                                                location.pathname === item.path;
                                                            const ItemIcon = item.icon;

                                                            const startsDropdown = !!item.parent && items[itemIndex - 1]?.parent !== item.parent;
                                                            const hasActiveChild = !!item.parent && items.some((i) => i.parent === item.parent && i.path === location.pathname);
                                                            const dropdownOpen = !!item.parent && (openDropdowns[item.parent] ?? hasActiveChild);

                                                            const menuItem = (
                                                                <SidebarMenuItem
                                                                    key={item.path}
                                                                    className={item.parent ? 'pl-3' : undefined}
                                                                    data-active={
                                                                        isSelected
                                                                            ? 'true'
                                                                            : 'false'
                                                                    }
                                                                >
                                                                    <SidebarMenuButton
                                                                        asChild
                                                                        isActive={isSelected}
                                                                        tooltip={item.name}
                                                                        className={cn(
                                                                            'py-1.5 px-2.5 h-auto text-[13px] rounded-md transition-all no-underline flex items-center justify-between w-full select-none',
                                                                            isSelected
                                                                                ? 'bg-primary/10 text-primary font-semibold dark:bg-primary/20'
                                                                                : 'text-slate-600 dark:text-slate-300 font-normal hover:bg-slate-200/40 dark:hover:bg-slate-800/40 hover:text-foreground'
                                                                        )}
                                                                    >
                                                                        <NavLink
                                                                            to={item.path}
                                                                            onClick={() => {
                                                                                if (
                                                                                    activeSystemId !==
                                                                                    system.id
                                                                                )
                                                                                    setActiveSystemId(
                                                                                        system.id
                                                                                    );
                                                                                if (isMobile)
                                                                                    setOpenMobile(
                                                                                        false
                                                                                    );
                                                                            }}
                                                                            className="flex justify-between items-center w-full no-underline hover:no-underline [text-decoration:none]"
                                                                        >
                                                                            <div className="flex items-center gap-2 min-w-0">
                                                                                {/* Flat 15px Page Icon */}
                                                                                <ItemIcon
                                                                                    size={15}
                                                                                    className={cn(
                                                                                        'shrink-0 transition-colors',
                                                                                        isSelected
                                                                                            ? 'text-primary'
                                                                                            : 'text-slate-400 dark:text-slate-500'
                                                                                    )}
                                                                                />
                                                                                <span className="truncate group-data-[collapsible=icon]:hidden">
                                                                                    {item.name}
                                                                                </span>
                                                                            </div>
                                                                            {count > 0 && (
                                                                                <span className="bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[10px] font-bold px-1.5 py-0.2 rounded-md shrink-0 group-data-[collapsible=icon]:hidden">
                                                                                    {count > 99
                                                                                        ? '99+'
                                                                                        : count}
                                                                                </span>
                                                                            )}
                                                                        </NavLink>
                                                                    </SidebarMenuButton>
                                                                </SidebarMenuItem>
                                                            );

                                                            if (!item.parent) return menuItem;
                                                            return (
                                                                <React.Fragment key={item.path}>
                                                                    {startsDropdown && (
                                                                        <SidebarMenuItem>
                                                                            <SidebarMenuButton
                                                                                aria-expanded={dropdownOpen}
                                                                                onClick={() => setOpenDropdowns((prev) => ({ ...prev, [item.parent!]: !dropdownOpen }))}
                                                                                className="py-1.5 px-2.5 h-auto text-[13px] rounded-md flex items-center justify-between w-full select-none text-slate-600 dark:text-slate-300"
                                                                            >
                                                                                <span className="flex items-center gap-2">
                                                                                    <FolderOpen size={15} className="shrink-0 text-slate-400" />
                                                                                    {item.parent}
                                                                                </span>
                                                                                <ChevronRight size={14} className={cn('text-slate-400 transition-transform', dropdownOpen && 'rotate-90')} />
                                                                            </SidebarMenuButton>
                                                                        </SidebarMenuItem>
                                                                    )}
                                                                    {dropdownOpen && menuItem}
                                                                </React.Fragment>
                                                            );
                                                        })}
                                                </SidebarMenu>
                                            </SidebarGroupContent>
                                        </CollapsibleSection>
                                    )}
                                </SidebarGroup>
                            );
                        })}
                    </div>
                )}
            </SidebarContent>

            <SidebarFooter className="p-2 border-t border-black/[0.06] dark:border-white/[0.06] flex flex-col gap-1">
                {/* Standalone Permanently Visible License Tab (Direct Link) */}
                <NavLink
                    to="/license"
                    onClick={() => {
                        if (isMobile) setOpenMobile(false);
                    }}
                    data-active={location.pathname === '/license' ? 'true' : 'false'}
                    className={({ isActive }) =>
                        cn(
                            'flex items-center gap-2.5 px-2 py-1.5 rounded-lg transition-colors no-underline select-none group-data-[collapsible=icon]:justify-center',
                            isActive
                                ? 'bg-primary/10 text-primary font-semibold dark:bg-primary/20'
                                : 'text-slate-700 dark:text-slate-300 font-medium hover:bg-slate-200/40 dark:hover:bg-slate-800/40 hover:text-foreground'
                        )
                    }
                    title="License Agreement"
                >
                    <div
                        className={cn(
                            'p-1 rounded-md flex items-center justify-center shrink-0 transition-colors',
                            location.pathname === '/license'
                                ? 'bg-primary/10 text-primary'
                                : 'bg-slate-200/50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400'
                        )}
                    >
                        <KeyRound size={18} />
                    </div>
                    <span className="truncate text-sm font-semibold group-data-[collapsible=icon]:hidden">
                        License Agreement
                    </span>
                </NavLink>

                <div className="text-center text-[11px] text-muted-foreground/70 group-data-[collapsible=icon]:hidden pt-1 border-t border-black/[0.04] dark:border-white/[0.04]">
                    Powered by{' '}
                    <a
                        href="https://botivate.in"
                        target="_blank"
                        rel="noreferrer"
                        className="text-foreground/80 font-medium hover:text-primary transition-colors"
                    >
                        Botivate
                    </a>
                </div>
            </SidebarFooter>

            {/* Mouse Click + Hold Drag Handle to Resize, Collapse or Expand */}
            <SidebarRail />
        </Sidebar>
    );
};
