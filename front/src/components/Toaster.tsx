import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, Info, X } from 'lucide-react';
import { useToast, Toast, ToastType } from '../context/ToastContext';

const ICONS: Record<ToastType, React.ReactNode> = {
    success: <CheckCircle2 className="w-5 h-5 text-green-500 flex-shrink-0" />,
    error: <XCircle className="w-5 h-5 text-red-500   flex-shrink-0" />,
    info: <Info className="w-5 h-5 text-blue-500  flex-shrink-0" />,
};

const BAR_COLOR: Record<ToastType, string> = {
    success: 'bg-green-500',
    error: 'bg-red-500',
    info: 'bg-blue-500',
};

const BG_COLOR: Record<ToastType, string> = {
    success: 'border-green-100 bg-white',
    error: 'border-red-100   bg-white',
    info: 'border-blue-100  bg-white',
};

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: (id: number) => void }) {
    const [visible, setVisible] = useState(false);

    useEffect(() => {
        // Slide in
        const t = setTimeout(() => setVisible(true), 10);
        return () => clearTimeout(t);
    }, []);

    const handleDismiss = () => {
        setVisible(false);
        setTimeout(() => onDismiss(toast.id), 300);
    };

    return (
        <div
            className={`relative flex items-start gap-3 w-80 rounded-xl border shadow-lg overflow-hidden pr-4 pl-3 py-3 transition-all duration-300 ${BG_COLOR[toast.type]} ${visible ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-8'}`}
        >
            {/* coloured left bar */}
            <div className={`absolute left-0 top-0 bottom-0 w-1 rounded-l-xl ${BAR_COLOR[toast.type]}`} />
            {ICONS[toast.type]}
            <p className="flex-1 text-sm text-gray-800 leading-snug pt-0.5">{toast.message}</p>
            <button
                onClick={handleDismiss}
                className="mt-0.5 text-gray-400 hover:text-gray-600 transition-colors flex-shrink-0"
            >
                <X className="w-4 h-4" />
            </button>
            {/* progress bar */}
            <div className={`absolute bottom-0 left-0 h-0.5 ${BAR_COLOR[toast.type]} animate-toast-progress`} />
        </div>
    );
}

export function Toaster() {
    const { toasts, dismiss } = useToast();

    return (
        <div className="fixed top-4 right-4 z-[9999] flex flex-col gap-2 pointer-events-none">
            {toasts.map(t => (
                <div key={t.id} className="pointer-events-auto">
                    <ToastItem toast={t} onDismiss={dismiss} />
                </div>
            ))}
        </div>
    );
}
