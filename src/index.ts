import dotenv from "dotenv";
import type { PipedrivePerson } from "./types/pipedrive";
import inputData from "./mappings/inputData.json";
import mappings from "./mappings/mappings.json";
import axios from "axios";

// Load environment variables from .env file
dotenv.config();

// Get API key and company domain from environment variables
const apiKey = process.env.PIPEDRIVE_API_KEY;
const companyDomain = process.env.PIPEDRIVE_COMPANY_DOMAIN;

//Type definitions
interface MappingConfig {
  pipedriveKey: string;
  inputKey: string;
}

interface PipedriveAPIResponse<T> {
  success: boolean;
  data: T;
}

interface SearchResultItem {
  item: {
    id: number;
    name: string;
    [key: string]: any;
  };
}

interface SearchResponseData {
  items: SearchResultItem[];
}

// Custom error class for Pipedrive API errors
class PipedriveAPIError extends Error {
  constructor(message: string, public statusCode?: number) {
    super(message);
    this.name = 'PipedriveAPIError';
  }
}

// Custom error class for validation errors
class ValidationError extends Error{
  constructor(message: string){
    super(message);
    this.name = 'ValidationError';
  }
}

/**
 * Makes API requests to Pipedrive with error handling
 */
async function callPipedriveAPI(
  endpoint: string,
  method: 'GET' | 'POST' | 'PUT' = 'GET',
  data?: any
): Promise<any> {

  // Edge Case 1: Validate environment variables
  if (!apiKey || !companyDomain) {
    throw new ValidationError(
      'Pipedrive API credentials are missing. Please check PIPEDRIVE_API_KEY and PIPEDRIVE_COMPANY_DOMAIN in your .env file.'
    )
  }

  const url = `https://${companyDomain}.pipedrive.com/api/v1/${endpoint}`;

  const config = {
    method,
    url,
    params: { api_token: apiKey },
    data: method !== 'GET' ? data : undefined,
    headers: {
      'Content-Type': 'application/json'
    },
    timeout: 1000 * 10 //10 second timeout
  }

  try {
    const response = await axios(config);
    //Validate Pipedrive API response structure
    if (!response.data || typeof response.data.success === 'undefined') {
      throw new PipedriveAPIError('Invalid API response format');
    }
    if (!response.data.success) {
      throw new PipedriveAPIError(`Pipedrive API error: ${response.data.error || 'Unknown error'}`)
    }
    
    return response.data;
  } catch (error) {
    if (error instanceof PipedriveAPIError) {
      throw error;
    }

    if (axios.isAxiosError(error)) {
      const status = error.response?.status;
      const statusText = error.response?.statusText || 'Unknown';
      if (status) {
        throw new PipedriveAPIError(`API Error ${status}: ${statusText}`, status);
      }
      throw new PipedriveAPIError('Network error: Cannot reach Pipedrive API');
    }
    //Unknow Error
    throw new PipedriveAPIError(`Unexpected error: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** 
 *  Gets nested value from object using dot notation (e.g., "phoneNumber.home")
*/
function getNestedValue(obj: any, path: string): any{
  if (!path) return null;
  let cur = obj;
  for (const key of path.split('.')) {
    if (cur == null || !(key in cur)) return null;
    cur = cur[key];
  }
  return cur;
}

/**
 * transform input data according to mappings
 * @param inputData - The source data object
 * @param mappings - Array of mapping configurations
 */
function transformData(inputData: any, mappings: MappingConfig[]): any{

  //Edge Case 2: Validate mappings configuration
  if (!Array.isArray(mappings) || mappings.length === 0) {
    throw new ValidationError('Invalid or empty mappings configuration');
  }
  //Check if required name mapping exists
  const hasNameMapping = mappings.some(mapping => mapping.pipedriveKey === 'name');
  if (!hasNameMapping) {
    throw new ValidationError('Name mapping is required but not found ');
  }

  const result: any = {};

  mappings.forEach(({ pipedriveKey, inputKey }) => {
    const value = getNestedValue(inputData, inputKey);
    if (value === null) return;

    if (pipedriveKey === 'email' || pipedriveKey === 'phone') {
      result[pipedriveKey] = [{ label: 'primary', value, primary: true }];
      return;
    }
    result[pipedriveKey] = value;
  });
  // Validate transformed data has required fields
  if (!result.name) {
    throw new ValidationError('Name field could not be mapped from input data');
  }
  return result;
}

/**
 * Main function: Syncs person data with Pipedrive:
 * 1. Transform input data using mappings
 * 2. Search for existing person by name
 * 3. Update existing person or create new one
 */
const syncPdPerson = async (): Promise<PipedrivePerson> => {
  try {
    // Step 1: Transform the inputData using mappings
    const transformedData = transformData(inputData, mappings);
    console.log('Transformed data:', transformedData);

    //Step 2: Search for existing person by name
    const searchName = transformedData.name;
    console.log(`Searching for person: "${searchName}"`);

    // First try exact match using API parameter
    const exactSearchResult: PipedriveAPIResponse<SearchResponseData> = await callPipedriveAPI(
      `persons/search?term=${encodeURIComponent(searchName)}&exact_match=true`
    );

    let person: PipedrivePerson;

    // Step 3: Create or Update
    if (exactSearchResult.data.items?.length > 0) {
      // Found exact match using API parameter
      const existingPerson = exactSearchResult.data.items[0].item;
      console.log(`Found exact match with ID: ${existingPerson.id}`);
      
      const updateResult: PipedriveAPIResponse<PipedrivePerson> = await callPipedriveAPI(
        `persons/${existingPerson.id}`,
        'PUT',
        transformedData
      );
      console.log('Person updated successfully');
      person = updateResult.data;
      
    } else {
      // No match found, create new person
      console.log('No exact match found, creating new person...');
      const createResult: PipedriveAPIResponse<PipedrivePerson> = await callPipedriveAPI(
        'persons',
        'POST',
        transformedData
      );
      console.log('Person created successfully');
      person = createResult.data;
    }

    console.log('Sync completed successfully for:', person.name);
    return person;

  } catch (error) {
    // Handle specific error types with messages
    if (error instanceof ValidationError) {
      console.error('Validation Error:', error.message);
      throw error
    } else if (error instanceof PipedriveAPIError) {
      console.error('Pipedrive API Error:', error.message);
      if (error.statusCode) {
        console.error(`Status code: ${error.statusCode}`);
      }
      throw error;
    } else { 
      console.error('Unexpected Error in syncPdPerson:', error);
      throw new Error(`Synchronization failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
};

// execute the synchronization func 
async function main() {
  try {
    const person = await syncPdPerson();
    console.log('Final result', person);
  } catch (error) {
    console.error('Sync Failed', error);
    process.exit(1);  
  }
}

main();
