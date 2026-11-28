import asyncHandler from '../utils/asyncHandler.js';
import * as projectService from '../services/projectService.js';
import * as presentationService from '../services/presentationService.js';

export const list = asyncHandler(async (req, res) => {
  const projects = await projectService.listProjects(req.user.id);
  res.status(200).json({ success: true, data: { projects } });
});

export const create = asyncHandler(async (req, res) => {
  const project = await projectService.createProject(req.user.id, req.body);
  res.status(201).json({ success: true, data: { project } });
});

// The project page renders its presentations from here, so the project
// detail payload carries their outline summaries alongside the project.
export const get = asyncHandler(async (req, res) => {
  const [project, presentations] = await Promise.all([
    projectService.getProject(req.user.id, req.params.id),
    presentationService.listPresentationsForProject(req.user.id, req.params.id),
  ]);
  res.status(200).json({ success: true, data: { project: { ...project, presentations } } });
});

export const remove = asyncHandler(async (req, res) => {
  const result = await projectService.deleteProject(req.user.id, req.params.id);
  res.status(200).json({ success: true, data: result });
});
