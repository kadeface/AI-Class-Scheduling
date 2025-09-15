import { useState, useEffect } from 'react';
import { getRoomTypes } from '../api';

/**
 * 场室类型Hook
 * 
 * Returns:
 *   object: 包含场室类型列表、加载状态、错误信息和刷新函数
 */
export const useRoomTypes = () => {
  const [roomTypes, setRoomTypes] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchRoomTypes = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await getRoomTypes();
      
      if (response.success && response.data) {
        setRoomTypes(response.data);
      } else {
        setError(response.message || '获取场室类型失败');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '获取场室类型失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRoomTypes();
  }, []);

  return { roomTypes, loading, error, refetch: fetchRoomTypes };
};