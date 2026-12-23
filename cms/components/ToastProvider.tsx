
'use client';

import React, {
    createContext,
    useContext,
    useState,
    useEffect,
    useCallback,
} from 'react';

import {
    CheckCircle2,
    Trash2,
    AlertTriangle,
    XCircle,
    Info,
    X,
    AlertCircle,
    RefreshCw,
} from 'lucide-react';

// ==========================================
// TYPES
// ==========================================

export type ToastType =
    | 'update'
    | 'change'
    | 'delete'
    | 'success'
    | 'error'
    | 'info';

export interface ToastItem {
    id: string;
    type: ToastType;
    title: string;
    message?: string;
    duration?: number;
    isClosing?: boolean;
    timestamp: string;
}

interface ToastOptions {
    type?: ToastType;
    title: string;
    message?: string;
    duration?: number;
}

export interface ConfirmDialogOptions {
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    type?: 'danger' | 'warning' | 'primary';
    onConfirm: () => void | Promise<void>;
    onCancel?: () => void;
}

interface ToastContextType {
    showToast: (options: ToastOptions) => void;
    notifyUpdate: (message: string, title?: string) => void;
    notifyChange: (message: string, title?: string) => void;
    notifyDelete: (message: string, title?: string) => void;
    notifySuccess: (message: string, title?: string) => void;
    notifyError: (message: string, title?: string) => void;
    confirmAction: (options: ConfirmDialogOptions) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(
    undefined
);

// ==========================================
// CONFIGURATION
// ==========================================

const TOAST_STYLES = {
    update: {
        icon: CheckCircle2,
        style: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400',
    },
    change: {
        icon: CheckCircle2,
        style: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400',
    },
    success: {
        icon: CheckCircle2,
        style: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400',
    },
    delete: {
        icon: Trash2,
        style: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    },
    error: {
        icon: XCircle,
        style: 'bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400',
    },
    info: {
        icon: Info,
        style: 'bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400',
    },
} as const;

const CONFIRM_STYLES = {
    danger: {
        icon: Trash2,
        iconStyle:
            'bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400',
        buttonStyle:
            'bg-red-600 hover:bg-red-700 focus-visible:ring-red-500',
    },
    warning: {
        icon: AlertTriangle,
        iconStyle:
            'bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400',
        buttonStyle:
            'bg-amber-600 hover:bg-amber-700 focus-visible:ring-amber-500',
    },
    primary: {
        icon: AlertCircle,
        iconStyle:
            'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400',
        buttonStyle:
            'bg-emerald-700 hover:bg-emerald-800 focus-visible:ring-emerald-500',
    },
} as const;

// ==========================================
// GLOBAL TOAST DISPATCHER
// ==========================================

export const cmsToast = {
    show: (options: ToastOptions) => {
        if (typeof window !== 'undefined') {
            window.dispatchEvent(
                new CustomEvent('cms:toast', {
                    detail: options,
                })
            );
        }
    },

    update: (
        message: string,
        title = 'Pembaruan Data Berhasil'
    ) => {
        cmsToast.show({
            type: 'update',
            title,
            message,
        });
    },

    change: (
        message: string,
        title = 'Perubahan Data Disimpan'
    ) => {
        cmsToast.show({
            type: 'change',
            title,
            message,
        });
    },

    delete: (
        message: string,
        title = 'Data Berhasil Dihapus'
    ) => {
        cmsToast.show({
            type: 'delete',
            title,
            message,
        });
    },

    success: (
        message: string,
        title = 'Berhasil Disimpan'
    ) => {
        cmsToast.show({
            type: 'success',
            title,
            message,
        });
    },

    error: (
        message: string,
        title = 'Terjadi Kesalahan'
    ) => {
        cmsToast.show({
            type: 'error',
            title,
            message,
        });
    },

    info: (
        message: string,
        title = 'Informasi'
    ) => {
        cmsToast.show({
            type: 'info',
            title,
            message,
        });
    },

    confirm: (options: ConfirmDialogOptions) => {
        if (typeof window !== 'undefined') {
            window.dispatchEvent(
                new CustomEvent('cms:confirm', {
                    detail: options,
                })
            );
        }
    },
};

// ==========================================
// TOAST NOTIFICATION CARD
// ==========================================

interface ToastCardProps {
    toast: ToastItem;
    onDismiss: (id: string) => void;
    onRemove: (id: string) => void;
}

function ToastCard({
    toast,
    onDismiss,
    onRemove,
}: ToastCardProps) {
    const config =
        TOAST_STYLES[toast.type] || TOAST_STYLES.info;

    const Icon = config.icon;

    // Auto dismiss dan cleanup timer
    useEffect(() => {
        const timer = window.setTimeout(
            () => {
                if (toast.isClosing) {
                    onRemove(toast.id);
                } else {
                    onDismiss(toast.id);
                }
            },
            toast.isClosing
                ? 180
                : Math.max(0, toast.duration ?? 4200)
        );

        return () => {
            window.clearTimeout(timer);
        };
    }, [
        toast.id,
        toast.duration,
        toast.isClosing,
        onDismiss,
        onRemove,
    ]);

    return (
        <div
            className={`
                pointer-events-auto
                relative w-full shrink-0
                overflow-hidden
                rounded-lg
                border border-slate-200
                bg-white
                shadow-lg shadow-slate-900/5
                dark:border-slate-700
                dark:bg-slate-900
                dark:shadow-black/20
                ${toast.isClosing
                    ? 'animate-toast-out'
                    : 'animate-toast-in'
                }
                motion-reduce:animate-none
            `}
        >
            <div className="flex items-start gap-3 p-3 sm:p-3.5">

                {/* Status Icon */}
                <div
                    className={`
                        flex shrink-0
                        h-8 w-8
                        sm:h-9 sm:w-9
                        items-center justify-center
                        rounded-md
                        ${config.style}
                    `}
                >
                    <Icon
                        className="h-[18px] w-[18px]"
                        strokeWidth={1.8}
                        aria-hidden="true"
                    />
                </div>

                {/* Content */}
                <div className="min-w-0 flex-1 py-0.5">
                    <h4
                        className="
                            text-[13px] sm:text-sm
                            font-semibold
                            leading-snug
                            text-slate-900
                            dark:text-slate-100
                            break-words
                            [overflow-wrap:anywhere]
                        "
                    >
                        {toast.title}
                    </h4>

                    {toast.message && (
                        <p
                            className="
                                mt-1
                                text-xs sm:text-[13px]
                                leading-relaxed
                                text-slate-500
                                dark:text-slate-400
                                break-words
                                [overflow-wrap:anywhere]
                            "
                        >
                            {toast.message}
                        </p>
                    )}
                </div>

                {/* Close Button */}
                <button
                    type="button"
                    onClick={() => onDismiss(toast.id)}
                    disabled={toast.isClosing}
                    aria-label="Tutup notifikasi"
                    className="
                        flex shrink-0
                        h-9 w-9
                        sm:h-8 sm:w-8
                        items-center justify-center
                        rounded-md
                        text-slate-400
                        hover:bg-slate-100
                        hover:text-slate-700
                        dark:hover:bg-slate-800
                        dark:hover:text-slate-200
                        focus-visible:outline-none
                        focus-visible:ring-2
                        focus-visible:ring-emerald-500
                        transition-colors
                        cursor-pointer
                    "
                >
                    <X
                        className="h-4 w-4"
                        strokeWidth={1.8}
                    />
                </button>

            </div>
        </div>
    );
}

// ==========================================
// TOAST PROVIDER
// ==========================================

export function ToastProvider({
    children,
}: {
    children: React.ReactNode;
}) {
    const [toasts, setToasts] = useState<ToastItem[]>([]);

    const [confirmState, setConfirmState] =
        useState<ConfirmDialogOptions | null>(null);

    const [confirmLoading, setConfirmLoading] =
        useState(false);

    const confirmTitleId = React.useId();
    const confirmDescriptionId = React.useId();

    // Remove toast after exit animation
    const removeToast = useCallback((id: string) => {
        setToasts((prev) =>
            prev.filter((toast) => toast.id !== id)
        );
    }, []);

    // Start toast exit animation
    const dismissToast = useCallback((id: string) => {
        setToasts((prev) =>
            prev.map((toast) =>
                toast.id === id
                    ? { ...toast, isClosing: true }
                    : toast
            )
        );
    }, []);

    // Show new toast
    const showToast = useCallback(
        ({
            type = 'update',
            title,
            message,
            duration = 4200,
        }: ToastOptions) => {
            const id = `toast-${Date.now()}-${Math.random()
                .toString(36)
                .substring(2, 9)}`;

            const timestamp =
                new Date().toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                });

            const newToast: ToastItem = {
                id,
                type,
                title,
                message,
                duration,
                isClosing: false,
                timestamp,
            };

            // Maksimal 4 notifikasi dalam satu waktu
            setToasts((prev) => [
                newToast,
                ...prev.slice(0, 3),
            ]);
        },
        []
    );

    // ==========================================
    // NOTIFICATION HELPERS
    // ==========================================

    const notifyUpdate = useCallback(
        (
            message: string,
            title = 'Pembaruan Data Berhasil'
        ) => {
            showToast({
                type: 'update',
                title,
                message,
            });
        },
        [showToast]
    );

    const notifyChange = useCallback(
        (
            message: string,
            title = 'Perubahan Data Disimpan'
        ) => {
            showToast({
                type: 'change',
                title,
                message,
            });
        },
        [showToast]
    );

    const notifyDelete = useCallback(
        (
            message: string,
            title = 'Data Berhasil Dihapus'
        ) => {
            showToast({
                type: 'delete',
                title,
                message,
            });
        },
        [showToast]
    );

    const notifySuccess = useCallback(
        (
            message: string,
            title = 'Berhasil Disimpan'
        ) => {
            showToast({
                type: 'success',
                title,
                message,
            });
        },
        [showToast]
    );

    const notifyError = useCallback(
        (
            message: string,
            title = 'Gagal Menyimpan Data'
        ) => {
            showToast({
                type: 'error',
                title,
                message,
            });
        },
        [showToast]
    );

    // ==========================================
    // CONFIRMATION HANDLERS
    // ==========================================

    const confirmAction = useCallback(
        (options: ConfirmDialogOptions) => {
            if (!confirmLoading) {
                setConfirmState(options);
            }
        },
        [confirmLoading]
    );

    const handleConfirmSubmit = async () => {
        if (!confirmState || confirmLoading) return;

        setConfirmLoading(true);

        try {
            await confirmState.onConfirm();
            setConfirmState(null);
        } catch (error) {
            console.error('Confirmation error:', error);
        } finally {
            setConfirmLoading(false);
        }
    };

    const handleConfirmCancel = useCallback(() => {
        if (confirmLoading) return;

        confirmState?.onCancel?.();
        setConfirmState(null);
    }, [confirmState, confirmLoading]);

    // ==========================================
    // GLOBAL EVENT LISTENERS
    // ==========================================

    useEffect(() => {
        const handleToastEvent = (event: Event) => {
            const customEvent =
                event as CustomEvent<ToastOptions>;

            if (customEvent.detail) {
                showToast(customEvent.detail);
            }
        };

        const handleConfirmEvent = (event: Event) => {
            const customEvent =
                event as CustomEvent<ConfirmDialogOptions>;

            if (customEvent.detail) {
                confirmAction(customEvent.detail);
            }
        };

        window.addEventListener(
            'cms:toast',
            handleToastEvent
        );

        window.addEventListener(
            'cms:confirm',
            handleConfirmEvent
        );

        return () => {
            window.removeEventListener(
                'cms:toast',
                handleToastEvent
            );

            window.removeEventListener(
                'cms:confirm',
                handleConfirmEvent
            );
        };
    }, [showToast, confirmAction]);

    // Lock body scroll when confirmation is open
    const isConfirmOpen = Boolean(confirmState);

    useEffect(() => {
        if (!isConfirmOpen) return;

        const previousOverflow =
            document.body.style.overflow;

        document.body.style.overflow = 'hidden';

        return () => {
            document.body.style.overflow =
                previousOverflow;
        };
    }, [isConfirmOpen]);

    // Close confirmation using Escape
    useEffect(() => {
        if (!confirmState) return;

        const handleKeyDown = (event: KeyboardEvent) => {
            if (
                event.key === 'Escape' &&
                !confirmLoading
            ) {
                handleConfirmCancel();
            }
        };

        window.addEventListener(
            'keydown',
            handleKeyDown
        );

        return () => {
            window.removeEventListener(
                'keydown',
                handleKeyDown
            );
        };
    }, [
        confirmState,
        confirmLoading,
        handleConfirmCancel,
    ]);

    const confirmConfig =
        CONFIRM_STYLES[confirmState?.type ?? 'primary'];

    const ConfirmIcon = confirmConfig.icon;

    return (
        <ToastContext.Provider
            value={{
                showToast,
                notifyUpdate,
                notifyChange,
                notifyDelete,
                notifySuccess,
                notifyError,
                confirmAction,
            }}
        >
            {children}

            {/* ======================================
                TOAST NOTIFICATIONS
            ====================================== */}

            <div
                aria-live="polite"
                aria-relevant="additions"
                className="
                    fixed
                    top-[max(12px,env(safe-area-inset-top))]
                    left-3 right-3
                    sm:top-5
                    sm:left-auto
                    sm:right-5
                    sm:w-[380px]
                    z-[99999]
                    flex flex-col gap-2
                    max-h-[85dvh]
                    overflow-y-auto
                    pointer-events-none
                    p-1
                "
            >
                {toasts.map((toast) => (
                    <ToastCard
                        key={toast.id}
                        toast={toast}
                        onDismiss={dismissToast}
                        onRemove={removeToast}
                    />
                ))}
            </div>

            {/* ======================================
                CONFIRMATION DIALOG
            ====================================== */}

            {confirmState && (
                <div
                    className="
                        fixed inset-0
                        z-[99998]
                        flex items-center justify-center
                        p-4 sm:p-6
                    "
                >
                    {/* Backdrop */}
                    <div
                        onClick={handleConfirmCancel}
                        className="
                            absolute inset-0
                            bg-black/50
                            backdrop-blur-sm
                            animate-in fade-in
                            duration-200
                            motion-reduce:animate-none
                        "
                    />

                    {/* Dialog */}
                    <div
                        role="alertdialog"
                        aria-modal="true"
                        aria-labelledby={confirmTitleId}
                        aria-describedby={
                            confirmDescriptionId
                        }
                        className="
                            relative z-10
                            w-full max-w-md
                            max-h-[calc(100dvh-2rem)]
                            overflow-y-auto
                            rounded-xl
                            border border-slate-200
                            bg-white
                            shadow-xl
                            dark:border-slate-700
                            dark:bg-slate-900
                            animate-in fade-in zoom-in-95
                            duration-200
                            motion-reduce:animate-none
                        "
                    >
                        <div className="p-5 sm:p-6">

                            {/* Header */}
                            <div className="flex items-start justify-between mb-4">
                                <div
                                    className={`
                                        flex h-11 w-11
                                        items-center
                                        justify-center
                                        rounded-lg
                                        ${confirmConfig.iconStyle}
                                    `}
                                >
                                    <ConfirmIcon
                                        className="h-5 w-5"
                                        strokeWidth={1.8}
                                    />
                                </div>

                                <button
                                    type="button"
                                    disabled={confirmLoading}
                                    onClick={
                                        handleConfirmCancel
                                    }
                                    aria-label="Tutup konfirmasi"
                                    className="
                                        flex h-8 w-8
                                        items-center
                                        justify-center
                                        rounded-md
                                        text-slate-400
                                        hover:bg-slate-100
                                        hover:text-slate-700
                                        dark:hover:bg-slate-800
                                        dark:hover:text-slate-200
                                        transition-colors
                                        cursor-pointer
                                        disabled:opacity-50
                                        disabled:cursor-not-allowed
                                    "
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>

                            {/* Content */}
                            <h3
                                id={confirmTitleId}
                                className="
                                    text-base sm:text-lg
                                    font-semibold
                                    text-slate-900
                                    dark:text-white
                                    leading-snug
                                    break-words
                                "
                            >
                                {confirmState.title}
                            </h3>

                            <p
                                id={confirmDescriptionId}
                                className="
                                    mt-2
                                    text-sm
                                    leading-relaxed
                                    whitespace-pre-wrap
                                    break-words
                                    [overflow-wrap:anywhere]
                                    text-slate-500
                                    dark:text-slate-400
                                "
                            >
                                {confirmState.message}
                            </p>
                        </div>

                        {/* Footer Actions */}
                        <div
                            className="
                                flex flex-col-reverse
                                sm:flex-row
                                sm:items-center
                                sm:justify-end
                                gap-2
                                px-5 py-4 sm:px-6
                                border-t border-slate-200
                                bg-slate-50
                                dark:border-slate-800
                                dark:bg-slate-900
                            "
                        >
                            <button
                                type="button"
                                disabled={confirmLoading}
                                onClick={handleConfirmCancel}
                                className="
                                    w-full sm:w-auto
                                    px-4 py-2.5
                                    rounded-md
                                    border border-slate-200
                                    bg-white
                                    text-sm font-medium
                                    text-slate-700
                                    hover:bg-slate-100
                                    dark:border-slate-700
                                    dark:bg-slate-800
                                    dark:text-slate-300
                                    dark:hover:bg-slate-700
                                    transition-colors
                                    cursor-pointer
                                    disabled:opacity-50
                                    disabled:cursor-not-allowed
                                "
                            >
                                {confirmState.cancelLabel ||
                                    'Batal'}
                            </button>

                            <button
                                type="button"
                                disabled={confirmLoading}
                                onClick={handleConfirmSubmit}
                                className={`
                                    w-full sm:w-auto
                                    flex items-center
                                    justify-center gap-2
                                    px-4 py-2.5
                                    rounded-md
                                    text-sm font-medium
                                    text-white
                                    transition-colors
                                    focus-visible:outline-none
                                    focus-visible:ring-2
                                    focus-visible:ring-offset-2
                                    cursor-pointer
                                    disabled:opacity-60
                                    disabled:cursor-not-allowed
                                    ${confirmConfig.buttonStyle}
                                `}
                            >
                                {confirmLoading && (
                                    <RefreshCw
                                        className="
                                            h-4 w-4
                                            animate-spin
                                            motion-reduce:animate-none
                                        "
                                    />
                                )}

                                <span>
                                    {confirmLoading
                                        ? 'Memproses...'
                                        : confirmState.confirmLabel ||
                                        'Ya, Konfirmasi'}
                                </span>
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </ToastContext.Provider>
    );
}

// ==========================================
// TOAST HOOK
// ==========================================

export function useToast(): ToastContextType {
    const context = useContext(ToastContext);

    if (!context) {
        return {
            showToast: cmsToast.show,
            notifyUpdate: cmsToast.update,
            notifyChange: cmsToast.change,
            notifyDelete: cmsToast.delete,
            notifySuccess: cmsToast.success,
            notifyError: cmsToast.error,
            confirmAction: cmsToast.confirm,
        };
    }

    return context;
}
