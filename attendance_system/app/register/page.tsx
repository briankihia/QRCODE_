'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function RegisterPage() {
    const router = useRouter();

    useEffect(() => {
        router.replace('/login');
    }, [router]);

    return (
        <div className="min-h-screen flex items-center justify-center bg-zinc-950 text-white">
            <p className="text-zinc-400 animate-pulse">Redirecting to login...</p>
        </div>
    );
}
