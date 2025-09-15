/**
 * 年级模板API
 * 
 * 提供年级模板的增删改查功能
 */

import { ApiResponse } from './api';

export interface GradeTemplate {
  _id: string;
  name: string;
  grade: number;
  subjects: string[];
  weeklyHours: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateGradeTemplateRequest {
  name: string;
  grade: number;
  subjects: string[];
  weeklyHours: number;
}

export interface UpdateGradeTemplateRequest extends Partial<CreateGradeTemplateRequest> {}

export const gradeTemplateApi = {
  /**
   * 获取年级模板列表
   */
  async getList(params?: {
    page?: number;
    limit?: number;
    grade?: number;
    keyword?: string;
  }): Promise<ApiResponse<{ items: GradeTemplate[]; total: number }>> {
    const searchParams = new URLSearchParams();
    if (params?.page) searchParams.append('page', params.page.toString());
    if (params?.limit) searchParams.append('limit', params.limit.toString());
    if (params?.grade) searchParams.append('grade', params.grade.toString());
    if (params?.keyword) searchParams.append('keyword', params.keyword);

    const response = await fetch(`/api/grade-templates?${searchParams}`);
    return response.json();
  },

  /**
   * 获取单个年级模板
   */
  async getById(id: string): Promise<ApiResponse<GradeTemplate>> {
    const response = await fetch(`/api/grade-templates/${id}`);
    return response.json();
  },

  /**
   * 创建年级模板
   */
  async create(data: CreateGradeTemplateRequest): Promise<ApiResponse<GradeTemplate>> {
    const response = await fetch('/api/grade-templates', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });
    return response.json();
  },

  /**
   * 更新年级模板
   */
  async update(id: string, data: UpdateGradeTemplateRequest): Promise<ApiResponse<GradeTemplate>> {
    const response = await fetch(`/api/grade-templates/${id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });
    return response.json();
  },

  /**
   * 删除年级模板
   */
  async delete(id: string): Promise<ApiResponse<void>> {
    const response = await fetch(`/api/grade-templates/${id}`, {
      method: 'DELETE',
    });
    return response.json();
  },
};
