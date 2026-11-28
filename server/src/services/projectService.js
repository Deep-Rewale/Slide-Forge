import Project from '../models/Project.js';
import ApiError from '../utils/ApiError.js';
import { LIMITS } from '../config/constants.js';

/** All projects owned by a user, most recently updated first. */
export async function listProjects(userId) {
  return Project.find({ user: userId }).sort({ updatedAt: -1 }).lean();
}

/** Fetch a single project, scoped to its owner. */
export async function getProject(userId, projectId) {
  const project = await Project.findOne({ _id: projectId, user: userId }).lean();
  if (!project) throw ApiError.notFound('Project not found.');
  return project;
}

export async function createProject(userId, { name, description = '' }) {
  const count = await Project.countDocuments({ user: userId });
  if (count >= LIMITS.maxProjectsPerUser) {
    throw ApiError.conflict(`You have reached the limit of ${LIMITS.maxProjectsPerUser} projects.`);
  }

  const project = await Project.create({ user: userId, name, description });
  return project.toObject();
}

/** Delete a project owned by the user; 404 when it does not exist or is not theirs. */
export async function deleteProject(userId, projectId) {
  const deleted = await Project.findOneAndDelete({ _id: projectId, user: userId });
  if (!deleted) throw ApiError.notFound('Project not found.');
  return { id: projectId };
}
