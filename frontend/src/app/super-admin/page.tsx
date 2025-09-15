/**
 * 超级管理员页面
 * 
 * 提供跨租户的数据查询和管理功能
 */

'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Search, Download, Filter, BarChart3, Users, Building2, Calendar } from 'lucide-react';

interface CrossTenantSchedule {
  id: string;
  semester: string;
  academicYear: string;
  dayOfWeek: number;
  period: number;
  weekType: string;
  status: string;
  notes?: string;
  createdAt: string;
  class: {
    id: string;
    name: string;
    grade: number;
    studentCount: number;
    campus: {
      id: string;
      name: string;
      school: {
        id: string;
        name: string;
        code: string;
        educationBureau: {
          id: string;
          name: string;
          region: {
            id: string;
            name: string;
            code: string;
          };
        };
      };
    };
  };
  course: {
    id: string;
    name: string;
    code: string;
    subject: string;
  };
  teacher: {
    id: string;
    name: string;
    employeeId: string;
    school: {
      id: string;
      name: string;
    };
  };
  room: {
    id: string;
    name: string;
    code: string;
    type: string;
    capacity: number;
  };
}

interface Stats {
  regions: number;
  bureaus: number;
  schools: number;
  users: number;
  activeSchedules: number;
}

export default function SuperAdminPage() {
  const [schedules, setSchedules] = useState<CrossTenantSchedule[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState({
    regionId: '',
    bureauId: '',
    schoolId: '',
    academicYear: '',
    semester: '',
    dayOfWeek: '',
    period: '',
    status: '',
    page: 1,
    limit: 20
  });
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 0
  });

  // 获取统计数据
  useEffect(() => {
    fetchStats();
  }, []);

  // 获取排课数据
  useEffect(() => {
    fetchSchedules();
  }, [filters]);

  const fetchStats = async () => {
    try {
      const response = await fetch('/api/super-admin/stats', {
        headers: {
          'x-school-id': 'super-admin',
          'x-user-id': 'super-admin'
        }
      });
      const data = await response.json();
      if (data.success) {
        setStats(data.data);
      }
    } catch (error) {
      console.error('获取统计数据失败:', error);
    }
  };

  const fetchSchedules = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([key, value]) => {
        if (value) params.append(key, value.toString());
      });

      const response = await fetch(`/api/super-admin/schedules?${params}`, {
        headers: {
          'x-school-id': 'super-admin',
          'x-user-id': 'super-admin'
        }
      });
      const data = await response.json();
      if (data.success) {
        setSchedules(data.data);
        setPagination(data.pagination);
      }
    } catch (error) {
      console.error('获取排课数据失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleFilterChange = (key: string, value: string) => {
    setFilters(prev => ({
      ...prev,
      [key]: value,
      page: 1 // 重置页码
    }));
  };

  const handlePageChange = (page: number) => {
    setFilters(prev => ({ ...prev, page }));
  };

  const exportSchedules = async () => {
    try {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([key, value]) => {
        if (value && key !== 'page' && key !== 'limit') {
          params.append(key, value.toString());
        }
      });

      const response = await fetch(`/api/super-admin/export-schedules?${params}`, {
        headers: {
          'x-school-id': 'super-admin',
          'x-user-id': 'super-admin'
        }
      });

      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'schedules.csv';
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
      }
    } catch (error) {
      console.error('导出失败:', error);
    }
  };

  const getDayOfWeekName = (day: number) => {
    const days = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
    return days[day - 1] || `周${day}`;
  };

  const getStatusBadge = (status: string) => {
    const statusMap = {
      active: { label: '正常', variant: 'default' as const },
      suspended: { label: '暂停', variant: 'secondary' as const },
      replaced: { label: '调课', variant: 'destructive' as const }
    };
    const config = statusMap[status as keyof typeof statusMap] || { label: status, variant: 'outline' as const };
    return <Badge variant={config.variant}>{config.label}</Badge>;
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">超级管理员控制台</h1>
          <p className="text-muted-foreground">跨租户数据查询和管理</p>
        </div>
        <Button onClick={exportSchedules} className="flex items-center gap-2">
          <Download className="h-4 w-4" />
          导出数据
        </Button>
      </div>

      {/* 统计卡片 */}
      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">区域数量</CardTitle>
              <Building2 className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.regions}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">教育局数量</CardTitle>
              <Building2 className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.bureaus}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">学校数量</CardTitle>
              <Building2 className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.schools}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">用户数量</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.users}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">活跃排课</CardTitle>
              <Calendar className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.activeSchedules}</div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* 查询和结果 */}
      <Tabs defaultValue="schedules" className="space-y-4">
        <TabsList>
          <TabsTrigger value="schedules">排课查询</TabsTrigger>
          <TabsTrigger value="filters">高级筛选</TabsTrigger>
        </TabsList>

        <TabsContent value="schedules" className="space-y-4">
          {/* 快速筛选 */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Filter className="h-5 w-5" />
                快速筛选
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                  <Label htmlFor="academicYear">学年</Label>
                  <Input
                    id="academicYear"
                    placeholder="2024-2025"
                    value={filters.academicYear}
                    onChange={(e) => handleFilterChange('academicYear', e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="semester">学期</Label>
                  <Select value={filters.semester} onValueChange={(value) => handleFilterChange('semester', value)}>
                    <SelectTrigger>
                      <SelectValue placeholder="选择学期" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">第一学期</SelectItem>
                      <SelectItem value="2">第二学期</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="dayOfWeek">星期</Label>
                  <Select value={filters.dayOfWeek} onValueChange={(value) => handleFilterChange('dayOfWeek', value)}>
                    <SelectTrigger>
                      <SelectValue placeholder="选择星期" />
                    </SelectTrigger>
                    <SelectContent>
                      {[1, 2, 3, 4, 5, 6, 7].map(day => (
                        <SelectItem key={day} value={day.toString()}>
                          {getDayOfWeekName(day)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="status">状态</Label>
                  <Select value={filters.status} onValueChange={(value) => handleFilterChange('status', value)}>
                    <SelectTrigger>
                      <SelectValue placeholder="选择状态" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">正常</SelectItem>
                      <SelectItem value="suspended">暂停</SelectItem>
                      <SelectItem value="replaced">调课</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 排课数据表格 */}
          <Card>
            <CardHeader>
              <CardTitle>排课数据</CardTitle>
              <CardDescription>
                共 {pagination.total} 条记录，第 {pagination.page} 页，共 {pagination.totalPages} 页
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex items-center justify-center py-8">
                  <div className="text-muted-foreground">加载中...</div>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>区域</TableHead>
                        <TableHead>教育局</TableHead>
                        <TableHead>学校</TableHead>
                        <TableHead>班级</TableHead>
                        <TableHead>课程</TableHead>
                        <TableHead>教师</TableHead>
                        <TableHead>教室</TableHead>
                        <TableHead>时间</TableHead>
                        <TableHead>状态</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {schedules.map((schedule) => (
                        <TableRow key={schedule.id}>
                          <TableCell>{schedule.class.campus.school.educationBureau.region.name}</TableCell>
                          <TableCell>{schedule.class.campus.school.educationBureau.name}</TableCell>
                          <TableCell>{schedule.class.campus.school.name}</TableCell>
                          <TableCell>
                            <div>
                              <div className="font-medium">{schedule.class.name}</div>
                              <div className="text-sm text-muted-foreground">
                                {schedule.class.grade}年级
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div>
                              <div className="font-medium">{schedule.course.name}</div>
                              <div className="text-sm text-muted-foreground">
                                {schedule.course.subject}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div>
                              <div className="font-medium">{schedule.teacher.name}</div>
                              <div className="text-sm text-muted-foreground">
                                {schedule.teacher.employeeId}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div>
                              <div className="font-medium">{schedule.room.name}</div>
                              <div className="text-sm text-muted-foreground">
                                {schedule.room.type} · {schedule.room.capacity}人
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div>
                              <div className="font-medium">
                                {getDayOfWeekName(schedule.dayOfWeek)} 第{schedule.period}节
                              </div>
                              <div className="text-sm text-muted-foreground">
                                {schedule.academicYear} 第{schedule.semester}学期
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>{getStatusBadge(schedule.status)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}

              {/* 分页 */}
              {pagination.totalPages > 1 && (
                <div className="flex items-center justify-between mt-4">
                  <div className="text-sm text-muted-foreground">
                    显示第 {(pagination.page - 1) * pagination.limit + 1} - {Math.min(pagination.page * pagination.limit, pagination.total)} 条，共 {pagination.total} 条
                  </div>
                  <div className="flex items-center space-x-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handlePageChange(pagination.page - 1)}
                      disabled={pagination.page <= 1}
                    >
                      上一页
                    </Button>
                    <span className="text-sm">
                      {pagination.page} / {pagination.totalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handlePageChange(pagination.page + 1)}
                      disabled={pagination.page >= pagination.totalPages}
                    >
                      下一页
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}