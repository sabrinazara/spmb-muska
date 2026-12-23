
'use client';

import { useEffect, useRef, useState } from 'react';
import type { PointerEvent, MouseEvent } from 'react';
import type { AnimationItem } from 'lottie-web';

interface ChatbotLottieProps {
    className?: string;
    onClick?: () => void;
    onSideChange?: (side: 'left' | 'right') => void;
}

interface Position {
    x: number;
    y: number;
}

interface DragState {
    pointerId: number;
    startX: number;
    startY: number;
    initialX: number;
    initialY: number;
    lastX: number;
    lastY: number;
}

const EDGE_MARGIN = 12;
const DRAG_THRESHOLD = 6;

export default function ChatbotLottie({
    className = '',
    onClick,
    onSideChange,
}: ChatbotLottieProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);

    const dragRef = useRef<DragState | null>(null);
    const hasDragged = useRef(false);
    const sideRef = useRef<'left' | 'right'>('right');

    const [isLoaded, setIsLoaded] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const [position, setPosition] = useState<Position | null>(null);

    // Membatasi posisi chatbot agar tidak keluar layar
    const clamp = (value: number, min: number, max: number) => {
        return Math.min(Math.max(value, min), Math.max(min, max));
    };

    // Load animasi Lottie
    useEffect(() => {
        let anim: AnimationItem | null = null;
        let isMounted = true;

        import('lottie-web')
            .then((lottieModule) => {
                const lottie = lottieModule.default;

                if (!containerRef.current || !isMounted) return;

                containerRef.current.innerHTML = '';

                anim = lottie.loadAnimation({
                    container: containerRef.current,
                    renderer: 'svg',
                    loop: true,
                    autoplay: true,
                    path: '/lottie/chatbot.json',
                });

                const adjustViewBox = () => {
                    const svg = containerRef.current?.querySelector('svg');

                    if (svg) {
                        svg.setAttribute('viewBox', '0 50 350 310');
                    }

                    if (isMounted) {
                        setIsLoaded(true);
                    }
                };

                anim.addEventListener('DOMLoaded', adjustViewBox);
            })
            .catch((err) => {
                console.error(
                    'Gagal memuat animasi Lottie chatbot:',
                    err
                );
            });

        return () => {
            isMounted = false;
            anim?.destroy();
        };
    }, []);

    // Menyesuaikan posisi ketika ukuran layar berubah
    useEffect(() => {
        const handleResize = () => {
            const button = buttonRef.current;

            if (!button || dragRef.current) return;

            const { width, height } = button.getBoundingClientRect();

            setPosition((previous) => {
                if (!previous) return null;

                return {
                    x:
                        sideRef.current === 'left'
                            ? EDGE_MARGIN
                            : Math.max(
                                EDGE_MARGIN,
                                window.innerWidth - width - EDGE_MARGIN
                            ),
                    y: clamp(
                        previous.y,
                        EDGE_MARGIN,
                        window.innerHeight - height - EDGE_MARGIN
                    ),
                };
            });
        };

        window.addEventListener('resize', handleResize);

        return () => {
            window.removeEventListener('resize', handleResize);
        };
    }, []);

    // Ketika pengguna mulai menekan chatbot
    const handlePointerDown = (
        event: PointerEvent<HTMLButtonElement>
    ) => {
        if (!event.isPrimary || event.button !== 0) return;

        const button = buttonRef.current;
        if (!button) return;

        const rect = button.getBoundingClientRect();

        hasDragged.current = false;

        dragRef.current = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            initialX: rect.left,
            initialY: rect.top,
            lastX: rect.left,
            lastY: rect.top,
        };

        button.setPointerCapture(event.pointerId);
    };

    // Ketika chatbot digeser
    const handlePointerMove = (
        event: PointerEvent<HTMLButtonElement>
    ) => {
        const drag = dragRef.current;
        const button = buttonRef.current;

        if (!drag || !button) return;
        if (event.pointerId !== drag.pointerId) return;

        const deltaX = event.clientX - drag.startX;
        const deltaY = event.clientY - drag.startY;

        // Membedakan klik biasa dan drag
        if (!hasDragged.current) {
            const distance = Math.hypot(deltaX, deltaY);

            if (distance < DRAG_THRESHOLD) return;

            hasDragged.current = true;
            setIsDragging(true);
        }

        const { width, height } = button.getBoundingClientRect();

        const x = clamp(
            drag.initialX + deltaX,
            EDGE_MARGIN,
            window.innerWidth - width - EDGE_MARGIN
        );

        const y = clamp(
            drag.initialY + deltaY,
            EDGE_MARGIN,
            window.innerHeight - height - EDGE_MARGIN
        );

        drag.lastX = x;
        drag.lastY = y;

        setPosition({ x, y });
    };

    // Snap otomatis ke sisi layar terdekat
    const handlePointerEnd = (
        event: PointerEvent<HTMLButtonElement>
    ) => {
        const drag = dragRef.current;
        const button = buttonRef.current;

        if (!drag || !button) return;
        if (event.pointerId !== drag.pointerId) return;

        dragRef.current = null;
        setIsDragging(false);

        if (!hasDragged.current) return;

        const { width, height } = button.getBoundingClientRect();

        const chatbotCenter = drag.lastX + width / 2;
        const screenCenter = window.innerWidth / 2;

        const side =
            chatbotCenter < screenCenter ? 'left' : 'right';

        const targetX =
            side === 'left'
                ? EDGE_MARGIN
                : Math.max(
                    EDGE_MARGIN,
                    window.innerWidth - width - EDGE_MARGIN
                );

        const targetY = clamp(
            drag.lastY,
            EDGE_MARGIN,
            window.innerHeight - height - EDGE_MARGIN
        );

        sideRef.current = side;

        setPosition({
            x: targetX,
            y: targetY,
        });

        onSideChange?.(side);
    };

    // Chat hanya terbuka jika pengguna benar-benar melakukan klik
    const handleClick = (
        event: MouseEvent<HTMLButtonElement>
    ) => {
        if (hasDragged.current && event.detail !== 0) {
            event.preventDefault();
            event.stopPropagation();
            return;
        }

        onClick?.();
    };

    return (
        <button
            ref={buttonRef}
            type="button"
            aria-label="Buka asisten chatbot SPMB"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            onLostPointerCapture={handlePointerEnd}
            onClick={handleClick}
            className={`
                fixed z-[1000]
                flex items-center justify-center
                touch-none select-none
                bg-transparent border-0 p-0
                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-emerald-500
                rounded-full
                ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}
                ${className || 'w-24 h-24 sm:w-28 sm:h-28'}
            `}
            style={{
                left: position ? `${position.x}px` : 'auto',
                top: position ? `${position.y}px` : 'auto',
                right: position ? 'auto' : `${EDGE_MARGIN}px`,
                bottom: position ? 'auto' : '24px',

                transition: isDragging
                    ? 'none'
                    : 'left 300ms cubic-bezier(0.22, 1, 0.36, 1), top 300ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
        >
            <div
                ref={containerRef}
                className={`
                    pointer-events-none
                    w-full h-full
                    flex items-center justify-center
                    transition-opacity duration-200
                    ${isLoaded ? 'opacity-100' : 'opacity-0'}
                `}
            />
        </button>
    );
}
